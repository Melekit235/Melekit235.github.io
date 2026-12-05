# КСиС (компьютерные системы и сети)

Хаб по сетям: модели OSI/TCP-IP, адресация, протоколы, маршрутизация и диагностика. Материал собран для подготовки к экзамену/собеседованию.

## Как пользоваться разделом

1. Освой [OSI/TCP-IP, адресацию и базовые сервисы](chapters/01-osi-tcpip.md).
2. Разбери [протоколы, маршрутизацию и сегментацию](chapters/02-protocols-routing.md).
3. Используй [диагностику и вопросы](chapters/03-interview.md) как практическую шпаргалку.

## Карта темы

| Блок | Что нужно уметь | Где смотреть |
|---|---|---|
| OSI / TCP-IP | Объяснить уровни, инкапсуляцию, PDU | [01-osi-tcpip](chapters/01-osi-tcpip.md) |
| IPv4/IPv6 | Читать адрес/маску/префикс, считать подсеть | [01-osi-tcpip](chapters/01-osi-tcpip.md) |
| DNS/DHCP/ARP | Понимать назначение и порядок работы | [01-osi-tcpip](chapters/01-osi-tcpip.md) |
| TCP/UDP/HTTP(S)/TLS | Сравнивать протоколы, знать типовые порты | [02-protocols-routing](chapters/02-protocols-routing.md) |
| Маршрутизация/VLAN/NAT/Firewall | Понимать базовую логику настройки и отладки | [02-protocols-routing](chapters/02-protocols-routing.md) |
| Диагностика | `ping`, `traceroute`, `nslookup`, `ss/netstat` | [03-interview](chapters/03-interview.md) |

## Быстрая шпаргалка

```text
OSI: 7 Application, 6 Presentation, 5 Session, 4 Transport, 3 Network, 2 Data Link, 1 Physical
TCP/IP: Application / Transport / Internet / Network Access

IPv4 private: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
Loopback: 127.0.0.1   APIPA: 169.254.0.0/16
IPv6: GUA 2000::/3, Link-local fe80::/10, ULA fc00::/7, Multicast ff00::/8

DNS 53, DHCP 67/68, HTTP 80, HTTPS 443, SSH 22
```

## Что важно уметь показать

- Посчитать сеть/хосты/broadcast для префикса (например `/26`).
- Объяснить, что происходит при открытии `https://example.com`.
- Сравнить TCP и UDP по гарантиям и сценариям.
- Разобрать базовый ACL: какое правило сработает и почему.
- Назвать последовательность диагностики при «нет интернета».

## Материалы

- Локальные: `todo/КСиС.docx`, практики по IPv6, ACL, итоговая шпора (если есть в репозитории).
- Связанные темы: [Linux](../../devops/linux/index.md), [Nginx/Apache](../../devops/nginx-apache/index.md), [OpenSSH](../../security/openssh/index.md), [Docker сети](../../devops/docker/index.md).