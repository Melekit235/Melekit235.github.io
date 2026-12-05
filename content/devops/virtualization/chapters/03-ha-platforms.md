# 03. HA, backup, платформы и практики

## 1. HA, FT, DRS — не одно и то же

| Термин | Что даёт | Что НЕ даёт |
|---|---|---|
| **HA (High Availability)** | Автоперезапуск VM на другом хосте при падении хоста | Нулевой downtime, нулевая потеря данных |
| **FT (Fault Tolerance)** | Непрерывная работа при отказе хоста (lockstep/replica) | Дёшево/для всех VM; обычно дорого по ресурсам |
| **DRS / Load Balancing** | Балансировка нагрузки/ресурсов по кластеру | Защиту от катастрофы сама по себе |
| **Live Migration** | Перемещение работающей VM между хостами | Замена backup/DR |

### Что нужно для HA кластера

- Минимум 2-3 хоста (лучше 3 для quorum).
- Shared storage или репликация (зависит от платформы).
- Надёжная сеть management/storage/migration.
- Quorum/fencing (чтобы избежать split-brain).
- Мониторинг и протестированный failover.

---

## 2. Live migration / vMotion / Live Migration

### Идея

Память VM копируется на целевой хост итеративно, в финале — короткая пауза (cutover), VM продолжает работать.

### Требования

- Совместимые CPU (один vendor, близкие поколения; EVC/CPU compatibility mode помогает).
- Доступ к виртуальным дискам с обоих хостов (shared storage) или storage migration/replication.
- Общая сеть/правильные vSwitch/bridge names.
- Достаточно ресурсов на целевом хосте.
- Совместимая версия гипервизора.

```powershell
# Hyper-V: live migration
Enable-VMMigration
Set-VMHost -VirtualMachineMigrationAuthenticationType Kerberos -UseAnyNetworkForMigration $false
Move-VM -Name app-01 -DestinationHost HV02 -IncludeStorage -DestinationStoragePath D:\VMs
```

```bash
# KVM/libvirt
virsh migrate --live --persistent --undefinesource app-01 qemu+ssh://kvm02/system
```

```bash
# Proxmox
qm migrate 110 pve02 --online
# С локальным диском (если поддерживается storage migration)
qm migrate 110 pve02 --online --with-local-disks --targetstorage local-lvm
```

### Ограничения

- PCI passthrough/SR-IOV обычно мешает live migration.
- Разные CPU flags могут ломать миграцию.
- Большая dirty page rate (нагруженная БД в RAM) удлиняет cutover.

---

## 3. Backup и DR

### Метрики

- **RPO** (Recovery Point Objective) — сколько данных допустимо потерять (например 15 минут).
- **RTO** (Recovery Time Objective) — за сколько нужно восстановить сервис.

### Правило 3-2-1

- 3 копии данных;
- 2 разных типа носителя;
- 1 копия offsite/offline.

### Application-consistent vs crash-consistent

| Тип | Как | Когда подходит |
|---|---|---|
| Crash-consistent | Как выключение из розетки | Простые stateless/файловые сервисы |
| Application-consistent | VSS/quiesce/agent, сброс буферов | БД, AD, Exchange, приложения с транзакциями |

### Инструменты/подходы

- Hyper-V: Windows Server Backup (базово), Veeam, Altaro, DPM.
- VMware: vSphere/CBT-based backup (Veeam и др.), snapshots + backup API.
- Proxmox: `vzdump`, Proxmox Backup Server (PBS), репликация.
- KVM: `virsh` + snapshots/qemu-img, Bacula/Bareos/Restic/борговские схемы на уровне гостя или storage.

```bash
# Proxmox vzdump
vzdump 110 --storage backup-nfs --mode snapshot --compress zstd
vzdump 110 --storage backup-nfs --mode stop   # downtime, но проще консистентность

# Restore
qmrestore /mnt/pve/backup-nfs/dump/vzdump-qemu-110-*.vma.zst 110 --storage local-lvm
```

```powershell
# Hyper-V export (не замена нормального backup, но полезно)
Export-VM -Name app-01 -Path E:\Exports
Import-VM -Path 'E:\Exports\app-01\Virtual Machines\*.vmcx' -Copy -GenerateNewId
```

### Репликация

Репликация != backup. Она копирует и ошибку/шифратор тоже.

- Hyper-V Replica — асинхронная репликация VM на другой хост/сайт.
- VMware Replication / SRM — DR orchestration.
- Proxmox Replication — ZFS-based incremental replication (обычно между нодами).

```bash
# Proxmox: настроить репликацию можно через UI или pvesr
pvesr list
pvesr status
```

---

## 4. Сравнение платформ

| Критерий | VMware vSphere/ESXi | Hyper-V | KVM/libvirt | Proxmox VE |
|---|---|---|---|---|
| Тип | Type 1, проприетарный | Type 1 (роль Windows) | Type 1 (Linux kernel) | Платформа на KVM+LXC |
| Управление | vCenter, ESXi host client | Hyper-V Manager, SCVMM, WAC, PowerShell | virsh/virt-manager/Cockpit/oVirt | Web UI, `qm`, `pvesh` |
| Live migration | vMotion | Live Migration | virsh migrate | qm migrate |
| Кластер/HA | HA/DRS/vSAN (лицензии) | Failover Cluster | oVirt/Pacemaker/самосбор | Встроенный cluster + HA Manager |
| Storage | VMFS, NFS, vSAN, iSCSI/FC | CSV, SMB3, S2D, iSCSI/FC | LVM, ZFS, Ceph, NFS, iSCSI | ZFS, Ceph, LVM, NFS, PBS |
| Snapshot/backup API | vSphere APIs, CBT | VSS/Hyper-V API | libvirt/qemu | vzdump, PBS, API |
| Стоимость | Лицензии (дороже) | Windows licensing / Azure Hybrid | Бесплатно (поддержка отдельно) | Бесплатно, подписка опциональна |
| Сильные стороны | Зрелая экосистема enterprise | Хорошо в Windows-среде | Гибкость, Linux-native | Быстрый старт, всё из коробки |
| Слабые стороны | Стоимость/lock-in | Экосистема вокруг Windows | Требует экспертизы | Enterprise-поддержка слабее VMware |

### Когда что выбирать

| Сценарий | Практичный выбор |
|---|---|
| Windows-центричная инфраструктура, AD-heavy | Hyper-V или VMware |
| Большой enterprise, зрелая поддержка/процессы | VMware |
| Linux-инфраструктура, кастомизация, дешевле | KVM/oVirt/Proxmox |
| Небольшой кластер/лаборатория/SMB | Proxmox VE |
| Облако/public cloud IaaS | Нативные VM провайдера (под капотом KVM/Xen/Hyper-V/свой) |

---

## 5. Практики эксплуатации

### Capacity planning

- Считать pCPU/vCPU ratio по профилю нагрузки.
- RAM с запасом под host/HA failover.
- Storage: IOPS/latency, а не только ГБ.
- N+1 для хостов (один может упасть).

### Мониторинг

Минимум:
- host CPU/RAM/disk latency/free space;
- VM CPU ready/steal, RAM swap, disk queue;
- состояние снапшотов;
- статус backup/replication;
- SMART/RAID/storage health.

```bash
# Пример быстрых проверок Linux/KVM host
uptime
free -h
df -h
iostat -xz 1 3
vmstat 1 3
```

```powershell
# Hyper-V
Get-VM | Select Name,State,Status,HealthState
Get-ClusterNode          # если кластер
Get-ClusterResource
```

### Патчинг

1. Проверить backup.
2. Сделать снапшот (краткосрочный) если рискованное изменение.
3. Вывести хост в maintenance (drain/migrate VM).
4. Патчить гипервизор.
5. Вернуть в кластер, проверить здоровье.
6. Удалить временный снапшот.

### Безопасность

- Отдельный management network.
- MFA/SSO для vCenter/Proxmox/SCVMM.
- Минимальные права (RBAC).
- Отключить неиспользуемые сервисы на хосте.
- Шифрование дисков/backup где нужно.
- Аудит действий админов.
- Не держать VM без Integration Tools/guest agent.

---

## 6. Troubleshooting сценарии

### VM тормозит

```text
Симптом: "всё медленно"
1. Host: CPU ready/steal, RAM pressure, datastore latency.
2. Guest: top/vmstat/free, disk queue, процессы.
3. Storage: снапшоты? thin full? shared datastore перегружен?
4. Network: drops/errors, MTU, перегруз uplink.
```

### VM не мигрируется

Чеклист:
- CPU compatibility/EVC.
- Одинаковый/доступный virtual switch.
- Доступ к datastore на обеих нодах.
- Версии гипервизора совместимы.
- Нет passthrough-устройств.
- Открыты порты/доступна сеть миграции.

### Datastore переполнен (thin)

Последствия: VM pause, corruption risk.

Действия:
1. Освободить место (удалить старые снапшоты/неиспользуемые ISO/templates).
2. Расширить storage.
3. Перенести VM/storage vMotion.
4. Найти VM с приростом диска (`qemu-img info`, `Get-VHD`, vCenter datastore views).
5. Настроить алерты на 70/80/90%.

### Split-brain / quorum

В кластере без quorum нельзя автоматически решать, какая сторона "главная". Нужны witness/quorum disk/cloud witness.

Симптомы: кластерные ресурсы не стартуют, fencing, "no quorum".

Практика: нечётное число голосующих узлов или witness.

---

## 7. Мини-шпаргалка команд

```powershell
# Hyper-V
Get-VMHost
Get-VM | Select Name,State,AutomaticStartAction,AutomaticStopAction
Get-VHD -Path D:\VMs\*.vhdx
Test-VHD -Path D:\VMs\app-01.vhdx
Measure-VM -VMName app-01
```

```bash
# KVM
virsh nodeinfo
virsh dominfo app-01
virsh domblklist app-01
virsh domiflist app-01
qemu-img check /var/lib/libvirt/images/app-01.qcow2
```

```bash
# Proxmox
pvecm status
qm config 110
qm listsnapshot 110
ha-manager status
cat /etc/pve/storage.cfg
``` 

На собесе хорошо звучит ответ, где ты называешь не только инструмент, но и **что именно проверяешь** (CPU ready/steal, datastore latency, quorum, RPO/RTO). 
