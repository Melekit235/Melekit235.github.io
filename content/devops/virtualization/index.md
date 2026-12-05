# Виртуализация (VMware / Hyper-V / KVM / Proxmox)

Практический хаб для собеседования и эксплуатации: гипервизоры, VM vs container, виртуализация CPU/RAM/диска/сети, снапшоты/шаблоны, HA/backup и сравнение платформ.

## Как учить

1. Понять базу: что именно виртуализируется и чем type 1 отличается от type 2.
2. Разобрать storage/network и жизненный цикл VM (шаблон → клон → снапшот → backup).
3. Освоить HA/миграции/backup и ограничения (RPO/RTO, shared storage, quorum).
4. Сравнить платформы и пройти interview Q&A с реальными командами.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Основы виртуализации](./chapters/01-basics.md) | type 1/2, VM vs container, CPU/RAM/storage/network virtualization, overcommit, ballooning, NUMA |
| [02. Сеть, хранилище, VM lifecycle](./chapters/02-network-storage.md) | vSwitch/VLAN/NAT/bridge, thick/thin, snapshots/clones/templates, cloud-init, virtio, команды |
| [03. HA, backup, платформы](./chapters/03-ha-platforms.md) | HA/DRS/live migration/replication/backup, VMware/Hyper-V/KVM/Proxmox, практики эксплуатации |
| [04. Interview Q&A](./chapters/04-interview.md) | 30+ вопросов и ответов: выбор платформы, troubleshooting, типовые ошибки |

## Быстрая шпаргалка

```powershell
# Hyper-V (PowerShell)
Get-VM | Select Name,State,CPUUsage,MemoryAssigned,Uptime
New-VM -Name app-01 -MemoryStartupBytes 4GB -Generation 2 -NewVHDPath "D:\VMs\app-01.vhdx" -NewVHDSizeBytes 60GB -SwitchName "vSwitch-External"
Set-VMProcessor -VMName app-01 -Count 2
Start-VM app-01
Checkpoint-VM -Name app-01 -SnapshotName "before-upgrade"
Get-VMSnapshot -VMName app-01
```

```bash
# KVM/libvirt
virsh list --all
virt-install --name app-01 --memory 4096 --vcpus 2 --disk size=40 --cdrom /iso/ubuntu.iso --os-variant ubuntu24.04 --network bridge=br0
virsh dominfo app-01
virsh snapshot-create-as app-01 before-upgrade "before upgrade"
qemu-img info /var/lib/libvirt/images/app-01.qcow2
```

```bash
# Proxmox
qm list
qm create 110 --name app-01 --memory 4096 --cores 2 --net0 virtio,bridge=vmbr0
qm importdisk 110 ubuntu.qcow2 local-lvm
qm start 110
qm snapshot 110 before-upgrade --description "before upgrade"
qm migrate 110 pve02 --online
```

## Частые проблемы (первым делом проверить)

| Симптом | Что проверить |
|---|---|
| VM тормозит | CPU ready/steal, overcommit RAM, ballooning/swap, IOPS datastore, snapshot chain |
| VM не видит сеть | VLAN tag, правильный vSwitch/bridge, firewall внутри гостя, virtio drivers |
| Диск переполнен | Thin provisioning: реальное место на datastore/LVM; снапшоты не удалены |
| Live migration не работает | Совместимость CPU, shared storage/replication, версия гипервизора, сеть миграции |
| VM не стартует после restore | Нехватка ресурсов, конфликт MAC/UUID, другой контроллер диска, Secure Boot/UEFI |
| Резервная копия "есть", но не восстанавливается | Тестовые restore, application consistency (VSS/quiesce), RTO не проверен |

## Мини-чеклист перед собесом

- [ ] Могу объяснить type 1/2 гипервизоры и VM vs container.
- [ ] Понимаю thin vs thick, snapshot vs backup, clone vs template.
- [ ] Знаю, что такое vCPU/pCPU, memory overcommit, ballooning, NUMA.
- [ ] Могу нарисовать сеть: uplink → vSwitch/bridge → VLAN → VM NIC.
- [ ] Понимаю live migration и требования к ней.
- [ ] Умею сравнить VMware/Hyper-V/KVM/Proxmox по кейсам.
