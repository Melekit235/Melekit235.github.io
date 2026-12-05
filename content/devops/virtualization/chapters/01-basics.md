# 01. Основы виртуализации

## 1. Что такое виртуализация

Виртуализация — абстракция аппаратных ресурсов (CPU, RAM, disk, network), позволяющая запускать несколько изолированных рабочих нагрузок на одном физическом хосте.

Выгоды:
- консолидация серверов и лучшее использование железа;
- изоляция окружений;
- быстрый provisioning (минуты вместо недель);
- снапшоты/шаблоны/клонирование;
- HA, live migration, DR.

Компромиссы:
- overhead (обычно небольшой, но есть);
- единая точка отказа на уровне хоста (решается кластером);
- сложность storage/network/лицензирования;
- риск "VM sprawl" и overcommit.

---

## 2. Гипервизоры Type 1 / Type 2

| Критерий | Type 1 (bare-metal) | Type 2 (hosted) |
|---|---|---|
| Где работает | Прямо на железе | Как приложение поверх ОС |
| Примеры | VMware ESXi, Hyper-V (роль), KVM, Xen, Proxmox VE | VirtualBox, VMware Workstation, Parallels |
| Производительность/overhead | Лучше, ближе к железу | Чуть больше overhead |
| Использование | Прод, дата-центры, кластеры | Разработка, тесты, десктоп |
| Управление | vCenter/SCVMM/Proxmox UI/libvirt | GUI/CLI на локальной ОС |

> На собесе: "Hyper-V технически ставится как роль Windows, но гипервизор работает под родительской partition — по поведению это type 1".

### KVM — важный нюанс

KVM — модуль ядра Linux (`kvm`, `kvm_intel`/`kvm_amd`), превращающий Linux в гипервизор. QEMU даёт эмуляцию устройств; вместе QEMU+KVM дают почти нативную виртуализацию. Управление часто через libvirt (`virsh`, `virt-manager`, Cockpit).

```bash
# Проверка поддержки виртуализации
lscpu | grep Virtualization
egrep -c '(vmx|svm)' /proc/cpuinfo
lsmod | grep kvm
```

---

## 3. VM vs Container

| Критерий | Virtual Machine | Container |
|---|---|---|
| Изоляция | Виртуальное железо, отдельное guest OS kernel | Процессы в namespaces/cgroups, общее ядро хоста |
| Старт | Секунды/минуты | Миллисекунды/секунды |
| Размер | ГБ (ОС + app) | МБ (app + deps) |
| Плотность | Ниже | Выше |
| Гостевая ОС | Любая поддерживаемая (Linux/Windows/BSD) | Совместимая с ядром хоста (Linux containers на Linux) |
| Безопасная граница | Сильнее (обычно) | Хорошая, но kernel shared |
| Типовой кейс | Разные ОС, legacy, strong isolation, stateful infra | Микросервисы, CI/CD, stateless apps |

Можно комбинировать: Kubernetes-кластер на VM.

---

## 4. Виртуализация CPU

### Термины

- **pCPU** — физическое ядро/поток хоста.
- **vCPU** — виртуальный CPU, который планирует гипервизор на pCPU.
- **CPU overcommit** — сумма vCPU VM больше, чем pCPU. Допустимо, если нагрузка не пиковая одновременно.
- **CPU ready / steal time** — VM ждёт, когда гипервизор даст pCPU. Высокое значение = contention.

```bash
# Linux внутри VM: steal виден в top/vmstat/mpstat
top    # поле st
mpstat 1 5
vmstat 1 5
```

### Hardware-assisted virtualization

- Intel VT-x / AMD-V — базовая виртуализация CPU.
- EPT/NPT (SLAT) — аппаратная виртуализация памяти (ускоряет page tables).
- VT-d/AMD-Vi (IOMMU) — проброс устройств (PCI passthrough/SR-IOV).

Без VT-x/AMD-V полноценная виртуализация современными гипервизорами невозможна/неэффективна.

### NUMA

На multi-socket серверах память локальна к своему CPU (NUMA node). VM лучше помещать в NUMA boundaries.

Проблема: vNUMA/большая VM пересекает NUMA nodes → выше latency памяти.

Практика: не давать VM больше vCPU/RAM, чем нужно; для крупных VM учитывать NUMA topology хоста.

---

## 5. Виртуализация памяти

### Механизмы

| Механизм | Суть | Риск |
|---|---|---|
| **Static allocation** | RAM зарезервирована VM | Простой, предсказуемый |
| **Overcommit** | Сумма RAM VM > физической RAM | Экономия, но риск давления |
| **Ballooning** | Драйвер в госте (balloon) "забирает" RAM у гостя для хоста | Может вызвать swap внутри гостя |
| **Transparent Page Sharing (TPS)** | Дедупликация одинаковых страниц | Экономия, но security-нюансы; в VMware ограничивали |
| **Swapping/hypervisor swap** | Хост свопит память VM на диск | Сильная деградация |
| **Memory compression** | Сжатие страниц | Компромисс CPU/RAM |

### Как понять, что VM страдает

Гость:
```bash
free -h
vmstat 1 5
cat /proc/meminfo | grep -i commit
# si/so > 0 постоянно — swap
```

Hyper-V:
```powershell
Get-VM | Select Name,MemoryAssigned,MemoryDemand,MemoryStatus
Get-Counter '\Hyper-V Dynamic Memory Balancer(*)\Available Memory'
```

KVM:
```bash
virsh dommemstat app-01
virsh dominfo app-01
```

Правило: для критичных БД/латентных сервисов избегать агрессивного overcommit и ballooning.

---

## 6. Виртуализация хранилища

### Слои

```text
Physical disks -> RAID/HBA/ZFS/Storage array
  -> Datastore (VMFS/NFS/iSCSI/LVM/ZFS/Ceph)
    -> Virtual disk (VMDK/VHDX/QCOW2/RAW)
      -> Filesystem in guest (ext4/xfs/NTFS)
```

### Типы виртуальных дисков

| Тип | Пример | Плюсы | Минусы |
|---|---|---|---|
| Thin-provisioned | VMDK thin, VHDX dynamic, QCOW2 | Экономит место | Риск overprovision, фрагментация, latency при росте |
| Thick eager/lazy / fixed | VMDK thick, VHDX fixed, RAW | Предсказуемо, часто быстрее | Занимает место сразу |

```bash
# QCOW2
qemu-img create -f qcow2 /var/lib/libvirt/images/app.qcow2 40G
qemu-img info /var/lib/libvirt/images/app.qcow2
qemu-img convert -O raw app.qcow2 app.raw
```

```powershell
# Hyper-V
New-VHD -Path D:\VMs\app.vhdx -SizeBytes 60GB -Dynamic
New-VHD -Path D:\VMs\data.vhdx -SizeBytes 200GB -Fixed
Get-VHD -Path D:\VMs\app.vhdx
```

### Контроллеры/драйверы

- IDE/SATA — совместимость, медленнее/ограниченнее.
- SCSI/virtio-scsi/LSI Logic — стандарт для серверов.
- **VirtIO** (KVM) — паравиртуальные драйверы для disk/network, лучше производительность.
- VMware Tools / Hyper-V Integration Services / QEMU guest agent — драйверы, time sync, quiesce, shutdown.

---

## 7. Виртуализация сети

### Базовые элементы

| Термин | Что это |
|---|---|
| vNIC | Виртуальная сетевая карта VM |
| vSwitch / bridge | Виртуальный коммутатор на хосте |
| Port group / VLAN | Логическая сегментация сети |
| Uplink | Физический NIC хоста, подключённый к vSwitch |
| NAT | VM выходят наружу через адрес хоста |
| Overlay (VXLAN/GENEVE) | Сеть поверх сети (SDN/кластеры) |

```text
VM vNIC -> vSwitch/bridge -> uplink (eth0) -> physical switch -> network
                     \-> VLAN tag 20
```

### Режимы

- **Bridge** — VM в той же L2-сети, что и хост (получает IP от DHCP сети).
- **NAT** — приватная сеть VM, выход через NAT хоста.
- **Host-only/Internal** — только между VM/с хостом, без выхода наружу.
- **SR-IOV / PCI passthrough** — почти прямой доступ к NIC, минимум latency, но меньше гибкости для миграции.

---

## 8. Overcommit и sizing

### Правила практики

- CPU overcommit допустим для dev/test (например 4:1), осторожно для prod.
- RAM overcommit опаснее CPU для stateful-сервисов.
- Storage thin overcommit требует мониторинга свободного места.
- Всегда оставлять headroom на хосте (HA failover, пики, обслуживание).

### Пример расчёта

Хост: 32 pCPU, 256 GB RAM.
VM: по 4 vCPU, 16 GB RAM.

- Без overcommit CPU: 8 VM по CPU (32/4).
- Без overcommit RAM: 16 VM по RAM (256/16), но реально меньше (резерв под hypervisor/HA).
- Если нагрузка лёгкая, можно 12 VM по CPU, но мониторить CPU ready.

---

## 9. Команды быстрой диагностики

```powershell
# Hyper-V host
Get-VM | Format-Table Name,State,CPUUsage,MemoryAssigned,MemoryDemand,Uptime
Get-VMHost | Select LogicalProcessorCount,MemoryCapacity
Get-VMSwitch
Measure-VM -Name app-01 | Select AvgCPU,AvgRAM,TotalDisk
```

```bash
# KVM host
virsh nodeinfo
virsh list --all
virsh domstats --cpu-total --balloon --vcpu --interface --block
top
free -h
```

```bash
# Proxmox
pvesh get /cluster/resources --type vm
qm status 110 --verbose
pveperf
```

Смысл: смотреть ресурс на двух уровнях — **host** (contention) и **guest** (pressure/swap/errors). 
