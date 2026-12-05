# 02. Сеть, хранилище, жизненный цикл VM

## 1. Сеть в виртуализации

### Модель

```text
                +----------------------------- Host -----------------------------+
VM1(vNIC) ---+                                                                |
             +--> vSwitch / bridge (vmbr0) -- VLAN/trunk -- uplink eth0 --> physical switch
VM2(vNIC) ---+                                                                |
VM3(vNIC) --- NAT network (virbr0) ---> iptables/nft NAT ---> uplink           |
                +---------------------------------------------------------------+
```

### Типовые режимы

| Режим | Где настраивается | Когда использовать |
|---|---|---|
| Bridge | Linux bridge / vSwitch external | VM должна быть "полноценным" хостом в сети |
| NAT | libvirt default / Hyper-V NAT | Лабы, изолированный выход наружу |
| Internal/Private | Hyper-V Private / isolated bridge | Трафик только между VM |
| Host-only | VirtualBox/Workstation | Хост <-> VM без внешней сети |
| VLAN tagged | VLAN ID на port group/NIC/bridge | Сегментация L2 |

### Linux bridge (KVM/Proxmox)

```bash
# Ubuntu netplan (bridge)
cat /etc/netplan/01-netcfg.yaml
```

```yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    eno1:
      dhcp4: false
  bridges:
    vmbr0:
      interfaces: [eno1]
      addresses: [192.168.10.20/24]
      routes:
        - to: default
          via: 192.168.10.1
      nameservers:
        addresses: [192.168.10.10, 1.1.1.1]
```

```bash
netplan apply
bridge link
ip a show vmbr0
```

### Hyper-V vSwitch

```powershell
# Внешний свитч (VM получает доступ в физическую сеть)
New-VMSwitch -Name "vSwitch-External" -NetAdapterName "Ethernet0" -AllowManagementOS $true

# Internal / Private
New-VMSwitch -Name "vSwitch-Internal" -SwitchType Internal
New-VMSwitch -Name "vSwitch-Private" -SwitchType Private

# Привязать VM
Connect-VMNetworkAdapter -VMName app-01 -SwitchName "vSwitch-External"

# VLAN
Set-VMNetworkAdapterVlan -VMName app-01 -Access -VlanId 20
# Trunk
Set-VMNetworkAdapterVlan -VMName fw-01 -Trunk -AllowedVlanIdList 20,30,40 -NativeVlanId 1
```

### KVM/libvirt сеть

```bash
virsh net-list --all
virsh net-info default
virsh net-dumpxml default

# Подключить VM к bridge
virt-install ... --network bridge=br0,model=virtio

# Изменить сеть у существующей VM (через XML)
virsh edit app-01
```

Пример фрагмента домена:

```xml
<interface type='bridge'>
  <source bridge='vmbr0'/>
  <model type='virtio'/>
</interface>
```

### Частые сетевые проблемы

| Симптом | Причина | Диагностика |
|---|---|---|
| VM не получает IP | DHCP не доходит / неверный VLAN | Проверить VLAN, port group, tcpdump на bridge |
| VM видит только gateway | Неверная маска/route | `ip a`, `ip r` внутри гостя |
| Нет сети после миграции | Другой vSwitch name / VLAN не прокинут | Сверить port group/bridge на хостах |
| Низкая скорость | E1000 вместо virtio/vmxnet3 | Поставить паравиртуальные драйверы |
| Потеря пакетов | MTU mismatch (jumbo frames) | Проверить MTU end-to-end |

---

## 2. Хранилище

### Основные модели

| Модель | Примеры | Плюсы | Минусы |
|---|---|---|---|
| Local storage | Local SSD/HDD, LVM, ZFS | Просто, дёшево, быстро | Нет shared storage для live migration (без репликации) |
| NAS (file) | NFS, SMB | Просто шарить, подходит для кластера | Зависимость от сети/latency |
| SAN (block) | iSCSI, FC | Производительность, централизованно | Дороже/сложнее |
| Distributed SDS | Ceph, vSAN | Масштабирование, отказоустойчивость | Сложность, нужна сеть/ресурсы |

### Форматы/типы дисков

| Платформа | Форматы | Thin/Thick |
|---|---|---|
| VMware | VMDK | thin / thick lazy / thick eager zeroed |
| Hyper-V | VHD / VHDX | dynamic / fixed / differencing |
| KVM/Proxmox | QCOW2 / RAW / LVM-thin / ZVOL | QCOW2 thin, RAW fixed-like, LVM-thin |

### Thick vs Thin

| Критерий | Thick/Fixed | Thin/Dynamic |
|---|---|---|
| Место на старте | Сразу всё | По мере записи |
| Производительность | Стабильнее | Может деградировать при росте |
| Риск | Переплата по месту | Overprovision и внезапный full datastore |
| Когда брать | БД, критичный prod | Dev/test, шаблоны, экономия |

### Практические команды

```bash
# KVM: создать/посмотреть/конвертировать
qemu-img create -f qcow2 -o preallocation=metadata /var/lib/libvirt/images/app.qcow2 60G
qemu-img info /var/lib/libvirt/images/app.qcow2
qemu-img convert -p -f qcow2 -O vmdk app.qcow2 app.vmdk

# Подключить диск к VM
virsh attach-disk app-01 /var/lib/libvirt/images/data.qcow2 vdb --subdriver qcow2 --persistent
```

```powershell
# Hyper-V
New-VHD -Path D:\VMs\data01.vhdx -SizeBytes 200GB -Dynamic
Add-VMHardDiskDrive -VMName app-01 -Path D:\VMs\data01.vhdx
Get-VHD -Path D:\VMs\data01.vhdx | Select Path,VhdType,Size,FileSize
Optimize-VHD -Path D:\VMs\data01.vhdx -Mode Full   # compact (после cleanup внутри гостя)
```

```bash
# Proxmox
qm config 110
qm set 110 --scsi1 local-lvm:32
qm resize 110 scsi0 +10G
pvesm status
```

### Резервное место для thin

Правило: мониторить **не только размер диска VM, но и свободное место datastore/pool**.

Типовая авария: 5 VM по 200 GB thin на datastore 300 GB. Пока все почти пустые — ок. Через месяц все выросли — datastore full, VM паузятся/падают.

---

## 3. Snapshots, clones, templates

### Snapshot

Снапшот фиксирует состояние VM (диск + опционально память/CPU state). Это **не backup**.

| Плюсы | Минусы |
|---|---|
| Быстрый откат перед обновлением | Растёт дельта, падает I/O |
| Удобно для теста | Долгое merge/delete на больших дисках |
| Можно автоматизировать | Риск забыть и заполнить datastore |

```powershell
# Hyper-V
Checkpoint-VM -Name app-01 -SnapshotName "before-upgrade"
Get-VMSnapshot -VMName app-01
Restore-VMSnapshot -Name "before-upgrade" -VMName app-01 -Confirm:$false
Remove-VMSnapshot -VMName app-01 -Name "before-upgrade"
```

```bash
# KVM
virsh snapshot-create-as --domain app-01 --name before-upgrade --description "before upgrade"
virsh snapshot-list app-01
virsh snapshot-revert app-01 before-upgrade
virsh snapshot-delete app-01 before-upgrade
```

```bash
# Proxmox
qm snapshot 110 before-upgrade --description "before upgrade"
qm listsnapshot 110
qm rollback 110 before-upgrade
qm delsnapshot 110 before-upgrade
```

### Snapshot vs Backup

| Критерий | Snapshot | Backup |
|---|---|---|
| Назначение | Короткий rollback point | Восстановление после аварии |
| Хранение | Обычно на том же storage | Отдельное хранилище |
| Защита от потери datastore | Нет | Да (если вынесен) |
| Срок жизни | Часы/дни | Дни/недели/месяцы |

### Clone

- **Full clone** — независимая копия.
- **Linked clone** — зависит от base disk (быстро, экономно, но риск цепочки зависимостей).

### Template

Шаблон — эталонный образ VM для повторяемого деплоя.

Практика подготовки шаблона:
1. Установить ОС и обновления.
2. Поставить агенты (qemu-guest-agent / VMware Tools / cloud-init).
3. Очистить SSH host keys, machine-id, временные файлы.
4. Обобщить (sysprep для Windows, cloud-init clean для Linux).
5. Конвертировать в template.

```bash
# Linux перед шаблонизацией (пример)
sudo cloud-init clean --logs
sudo truncate -s 0 /etc/machine-id
sudo rm -f /etc/ssh/ssh_host_*
history -c
```

```powershell
# Windows обобщение (осторожно, разрушительно для текущего образа)
# sysprep /generalize /oobe /shutdown /mode:vm
```

---

## 4. Cloud-init

Cloud-init инициализирует VM при первом запуске: hostname, users, SSH keys, packages, network, команды.

### Пример cloud-config

```yaml
#cloud-config
hostname: app-01
manage_etc_hosts: true
users:
  - name: devops
    groups: [sudo]
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... user@laptop
package_update: true
packages:
  - qemu-guest-agent
  - curl
runcmd:
  - [ systemctl, enable, --now, qemu-guest-agent ]
```

### Proxmox + cloud-init

```bash
# Создать VM из cloud image
qm create 9000 --name ubuntu-template --memory 2048 --cores 2 --net0 virtio,bridge=vmbr0
qm importdisk 9000 noble-server-cloudimg-amd64.img local-lvm
qm set 9000 --scsihw virtio-scsi-pci --scsi0 local-lvm:vm-9000-disk-0
qm set 9000 --ide2 local-lvm:cloudinit
qm set 9000 --boot c --bootdisk scsi0
qm set 9000 --serial0 socket --vga serial0
qm set 9000 --ciuser devops --sshkeys ~/.ssh/id_ed25519.pub --ipconfig0 ip=dhcp
qm template 9000

# Клон из шаблона
qm clone 9000 110 --name app-01 --full
qm set 110 --ipconfig0 ip=192.168.10.50/24,gw=192.168.10.1
qm start 110
```

---

## 5. VirtIO / drivers / guest tools

| Платформа | Что ставить в гостя | Зачем |
|---|---|---|
| KVM/Proxmox | `qemu-guest-agent`, virtio drivers | IP reporting, graceful shutdown, freeze/thaw, производительность |
| Hyper-V | Integration Services (встроены в современные Windows/Linux) | time sync, heartbeat, shutdown, VSS |
| VMware | VMware Tools / open-vm-tools | drivers, quiesce, метрики, graceful ops |

```bash
# Debian/Ubuntu в KVM
sudo apt-get install -y qemu-guest-agent
sudo systemctl enable --now qemu-guest-agent
```

Без guest tools частые проблемы: "грязный" shutdown, нет IP в UI, неконсистентные бэкапы, плохая сеть/диск.

---

## 6. Lifecycle VM (практический поток)

```text
Template/Image
  -> Create/Clone
    -> Cloud-init / Sysprep
      -> Join to domain / install app
        -> Backup policy + monitoring
          -> Patch (snapshot before change)
            -> Decommission (backup, revoke certs, DNS/AD cleanup)
```

### Команды жизненного цикла

```powershell
# Hyper-V
New-VM -Name app-01 -Generation 2 -MemoryStartupBytes 4GB -VHDPath D:\VMs\app-01.vhdx -SwitchName vSwitch-External
Set-VMProcessor app-01 -Count 2
Set-VMMemory app-01 -DynamicMemoryEnabled $true -MinimumBytes 1GB -StartupBytes 4GB -MaximumBytes 8GB
Start-VM app-01
Stop-VM app-01 -Shutdown
Remove-VM app-01 -Force   # не удаляет VHD автоматически во всех сценариях
```

```bash
# KVM
virt-install --name app-01 --memory 4096 --vcpus 2 --disk path=/var/lib/libvirt/images/app-01.qcow2,size=40 --import --os-variant ubuntu24.04 --network bridge=br0 --noautoconsole
virsh start app-01
virsh shutdown app-01
virsh destroy app-01      # жесткое выключение (как power off)
virsh undefine app-01 --remove-all-storage
```

```bash
# Proxmox
qm clone 9000 110 --name app-01 --full
qm set 110 --cores 2 --memory 4096 --ipconfig0 ip=dhcp
qm start 110
qm shutdown 110
qm stop 110               # hard stop
qm destroy 110 --purge
```

---

## 7. Типовые ошибки

| Ошибка | Последствие | Как избежать |
|---|---|---|
| Снапшот оставили на недели | Рост latency, переполнение datastore | Политика: TTL снапшота, алерты |
| Thin без мониторинга | VM падают при full storage | Мониторинг datastore/LVM/ZFS capacity |
| Нет guest agent/tools | Плохие backup/shutdown | Включить в шаблон |
| VM создана "вручную" без стандарта | Конфигурационный дрейф | Шаблоны + cloud-init + IaC |
| Одинаковые SID/hostname/SSH keys в клонах | Конфликты в сети/домене | sysprep/cloud-init clean |
| Не проверяют restore | Backup бесполезен в аварии | Регулярные test restore |
