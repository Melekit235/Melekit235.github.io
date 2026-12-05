# 02. Kubernetes: сеть и storage

## 1. Сеть Kubernetes (модель)

Базовые правила модели:
- каждый Pod получает свой IP;
- Pod'ы могут общаться друг с другом без NAT (в пределах кластера);
- контейнеры внутри Pod делят network namespace (`localhost`).

Реализацию обеспечит CNI-плагин (Calico, Cilium, Flannel и др.).

---

## 2. Service и DNS

### Типы Service

| Тип | Доступ | Когда |
|---|---|---|
| ClusterIP | только внутри кластера | внутренние сервисы |
| NodePort | `<NodeIP>:<NodePort>` | простая внешняя публикация/отладка |
| LoadBalancer | внешний IP/LB | прод-доступ в облаке |
| ExternalName | DNS CNAME | ссылка на внешний сервис |

```yaml
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  type: ClusterIP
  selector:
    app: api
  ports:
    - name: http
      port: 80        # порт Service
      targetPort: 8080 # порт контейнера
```

### DNS

CoreDNS создаёт DNS-имена сервисам:
- `api` (в том же namespace)
- `api.default.svc.cluster.local`

Проверка:
```bash
kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- nslookup api
kubectl run tmp --rm -it --image=curlimages/curl --restart=Never -- curl -s http://api/health
```

---

## 3. Ingress

**Ingress** — HTTP/HTTPS маршрутизация в кластер (L7): host/path -> Service.

Нужен Ingress Controller (nginx ingress, traefik, haproxy, облачный контроллер).

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web-ingress
  annotations:
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
spec:
  ingressClassName: nginx
  rules:
    - host: app.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
```

TLS:
```yaml
spec:
  tls:
    - hosts:
        - app.example.com
      secretName: app-tls
```

### Service vs Ingress

| | Service | Ingress |
|---|---|---|
| Уровень | L4 (TCP/UDP) | L7 (HTTP/HTTPS) |
| Маршрутизация | по порту на Pod'ы | по host/path |
| TLS termination | обычно нет | да |
| Когда | базовый доступ | веб-маршрутизация |

---

## 4. NetworkPolicy

По умолчанию Pod'ы обычно могут общаться свободно (зависит от CNI). **NetworkPolicy** ограничивает трафик.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-allow-web
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: web
      ports:
        - protocol: TCP
          port: 8080
```

Важно: NetworkPolicy работает только если CNI её поддерживает.

---

## 5. Storage: Volume, PV, PVC

Контейнерный диск эфемерный. Для персистентных данных используют volumes/PV/PVC.

### Volume в Pod (базовый уровень)

```yaml
volumes:
  - name: cache
    emptyDir: {}
```

`emptyDir` живёт пока жив Pod (не переживает пересоздание Pod).

### PersistentVolume (PV) и PersistentVolumeClaim (PVC)

- **PV** — ресурс хранения в кластере (админ/динамически провиженен).
- **PVC** — запрос приложения на хранение.
- **StorageClass** — как динамически создавать PV.

PVC:
```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pg-data
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
  storageClassName: standard
```

Использование в Pod:
```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: pg-data
containers:
  - name: postgres
    image: postgres:16
    volumeMounts:
      - name: data
        mountPath: /var/lib/postgresql/data
```

### Access Modes

| Mode | Значение |
|---|---|
| ReadWriteOnce (RWO) | чтение/запись одной нодой |
| ReadOnlyMany (ROX) | чтение многими нодами |
| ReadWriteMany (RWX) | чтение/запись многими нодами (не все сториджи поддерживают) |

---

## 6. StatefulSet (когда нужны стабильные identity/data)

Для stateful-приложений (БД, очереди с диском):
- стабильные имена Pod (`db-0`, `db-1`);
- стабильные DNS;
- отдельный PVC на реплику (через `volumeClaimTemplates`).

Для stateless web обычно достаточно Deployment.

---

## 7. Практические команды

```bash
kubectl get svc,ep,endpointslices
kubectl describe svc api
kubectl get ingress
kubectl describe ingress web-ingress
kubectl get pvc,pv,storageclass
kubectl describe pvc pg-data
```

`Endpoints`/`EndpointSlice` показывают, на какие Pod IP реально смотрит Service. Если пусто — selector не совпал или Pod не ready.

---

## 8. Типовые ошибки

| Проблема | Причина | Диагностика |
|---|---|---|
| Service не ведёт на Pod | selector не совпадает с labels | `kubectl get ep`, `describe svc` |
| Service есть, но трафика нет | Pod not ready | `kubectl get pods`, readiness probe |
| Ingress 404 | неправильный host/path/service/port | `describe ingress`, логи ingress controller |
| PVC Pending | нет подходящего PV/StorageClass | `describe pvc`, `get storageclass` |
| Данные пропали после рестарта Pod | использовали `emptyDir` | использовать PVC |
| NetworkPolicy "всё отрезала" | забыли egress/DNS правила | проверить policy types и DNS |

При ограничении egress не забудь разрешить DNS (`kube-dns/coredns`, порт 53), иначе сервис не сможет резолвить имена.

---

## Вопросы на собеседовании

1. **Как Pod'ы находят друг друга?**  
   Через Service и DNS (CoreDNS). Service даёт стабильное имя и IP.

2. **Разница port и targetPort в Service?**  
   `port` — порт сервиса, `targetPort` — порт контейнера/Pod.

3. **Зачем Ingress, если есть Service?**  
   Ingress даёт L7-маршрутизацию (host/path), TLS, правила HTTP. Service — L4-балансировка.

4. **Что такое PVC/PV?**  
   PVC — запрос на хранилище от приложения; PV — фактический ресурс хранения.

5. **Когда нужен StatefulSet?**  
   Когда важны стабильная сетовая идентичность и персистентные данные на реплику.

6. **Почему Service без endpoints?**  
   Не совпал selector, Pod'ы не созданы или не готовы (readiness).

7. **Что делает NetworkPolicy?**  
   Ограничивает ingress/egress трафик для Pod'ов на уровне сетевой политики (если поддерживает CNI).