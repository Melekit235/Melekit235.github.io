# 01. Kubernetes: архитектура и основные объекты

## 1. Что такое Kubernetes

**Kubernetes (K8s)** — оркестратор контейнеров: запускает, масштабирует, восстанавливает и обновляет приложения в кластере.

Что даёт:
- декларативное управление (desired state);
- self-healing (перезапуск, пересоздание);
- scaling;
- rolling updates/rollback;
- service discovery и конфигурация.

---

## 2. Архитектура кластера

```text
Control Plane: API Server, etcd, Scheduler, Controller Manager
        |
      Nodes: kubelet, kube-proxy, container runtime, Pods
```

### Control Plane

| Компонент | Роль |
|---|---|
| `kube-apiserver` | единая точка входа (REST API), authn/authz/admission |
| `etcd` | распределённое хранилище состояния кластера |
| `kube-scheduler` | выбирает node для нового Pod |
| `kube-controller-manager` | контроллеры (Deployment, Node, Job и др.) поддерживают desired state |
| `cloud-controller-manager` | интеграция с облаком (LB, диски, ноды) |

### Node

| Компонент | Роль |
|---|---|
| `kubelet` | агент на ноде, запускает Pod по спецификации |
| `container runtime` | containerd/CRI-O, запускает контейнеры |
| `kube-proxy` | сетевые правила для Service (зависит от реализации) |

**Важно:** `kubectl` общается с API Server, не с подами напрямую "магически".

---

## 3. Основные объекты

### Pod
Минимальная deployable-единица. Один или несколько контейнеров с общими network namespace и volumes.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hello
spec:
  containers:
    - name: app
      image: nginx:1.27
      ports:
        - containerPort: 80
```

Обычно Pod напрямую не создают — используют Deployment.

### Deployment
Управляет ReplicaSet и Pod'ами: replicas, rolling update, rollback.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80
```

### ReplicaSet
Поддерживает нужное число Pod-реплик. Обычно управляется Deployment.

### Service
Стабильная виртуальная точка доступа к Pod'ам по label selector.

Типы:
- `ClusterIP` (дефолт) — внутри кластера;
- `NodePort` — порт на каждой ноде;
- `LoadBalancer` — внешний LB (обычно в облаке);
- `Headless` (`clusterIP: None`) — DNS на Pod'ы.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
  type: ClusterIP
```

### Namespace
Логическая изоляция ресурсов внутри кластера (`dev`, `stage`, `prod`, `kube-system`).

```bash
kubectl get ns
kubectl get pods -n kube-system
```

---

## 4. Labels, selectors, annotations

**Labels** — ключ/значение для выбора и группировки.
```yaml
metadata:
  labels:
    app: web
    tier: frontend
```

**Selector** использует labels:
```bash
kubectl get pods -l app=web
```

**Annotations** — не для селекции, а для метаданных (описания, checksum, настройки контроллеров).

---

## 5. ConfigMap и Secret

### ConfigMap — неконфиденциальная конфигурация

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_ENV: prod
  LOG_LEVEL: info
```

### Secret — чувствительные данные (base64 в манифесте, не шифрование само по себе)

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: app-secret
type: Opaque
stringData:
  DB_PASSWORD: supersecret
```

Подключение:
```yaml
envFrom:
  - configMapRef:
      name: app-config
  - secretRef:
      name: app-secret
```

Или как файлы через volume.

---

## 6. Probes (health checks)

| Probe | Вопрос | Если фейл |
|---|---|---|
| `livenessProbe` | процесс "жив"? | контейнер перезапустят |
| `readinessProbe` | готов принимать трафик? | Pod уберут из endpoints Service |
| `startupProbe` | приложение уже стартовало? | задерживает liveness/readiness на старте |

```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 8080
  initialDelaySeconds: 10
  periodSeconds: 10
readinessProbe:
  httpGet:
    path: /ready
    port: 8080
  periodSeconds: 5
```

Частая ошибка: liveness слишком агрессивный → рестарт-луп.

---

## 7. Requests/Limits

```yaml
resources:
  requests:
    cpu: "100m"
    memory: "128Mi"
  limits:
    cpu: "500m"
    memory: "256Mi"
```

- **requests** — что планировщик гарантирует/учитывает при размещении.
- **limits** — верхняя граница.
- Память выше limit → OOMKill.
- CPU выше limit → throttling.

QoS классы: Guaranteed, Burstable, BestEffort (влияет на eviction).

---

## 8. Базовые kubectl команды

```bash
kubectl get pods -o wide
kubectl get deploy,svc,ingress
kubectl describe pod <name>
kubectl logs <pod> -c <container>
kubectl logs <pod> --previous
kubectl exec -it <pod> -- sh
kubectl apply -f manifest.yaml
kubectl delete -f manifest.yaml
kubectl rollout status deploy/web
kubectl rollout undo deploy/web
```

`describe` и `events` — первые инструменты при дебаге.

---

## Вопросы на собеседовании

1. **Роль API Server и etcd?**  
   API Server — точка входа и валидация/доступ к API. etcd — источник истины о состоянии кластера.

2. **Что делает Scheduler?**  
   Выбирает node для Pod без назначенной ноды с учётом ресурсов/constraints.

3. **Pod vs Deployment?**  
   Pod — единица запуска. Deployment управляет жизненным циклом набора Pod'ов (replicas, updates, rollback).

4. **Зачем Service?**  
   Даёт стабильный DNS/IP и балансировку на Pod'ы, которые меняются.

5. **Разница ConfigMap и Secret?**  
   ConfigMap для обычной конфигурации, Secret для чувствительных данных (но base64 не равно шифрование).

6. **Liveness vs readiness?**  
   Liveness перезапускает контейнер; readiness убирает Pod из трафика.

7. **Requests vs limits?**  
   Requests для scheduling, limits для ограничения потребления. Memory over limit -> OOMKill.