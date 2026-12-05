# 03. Kubernetes: деплой и отладка

## 1. Деплой через Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: api
          image: ghcr.io/org/api:1.2.3
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet: { path: /ready, port: 8080 }
          livenessProbe:
            httpGet: { path: /healthz, port: 8080 }
          resources:
            requests: { cpu: "100m", memory: "128Mi" }
            limits:   { cpu: "500m", memory: "256Mi" }
```

Команды:
```bash
kubectl apply -f deploy.yaml
kubectl rollout status deployment/api
kubectl rollout history deployment/api
kubectl rollout undo deployment/api
kubectl rollout undo deployment/api --to-revision=2
```

---

## 2. Стратегии обновления

### RollingUpdate (дефолт)
Постепенно заменяет Pod'ы. Нужны readiness probes, иначе трафик пойдёт в неготовые Pod'ы.

Параметры:
- `maxSurge` — сколько дополнительных Pod можно создать.
- `maxUnavailable` — сколько Pod может быть недоступно.

### Recreate
Сначала убивает старые, потом создаёт новые. Есть даунтайм; подходит, когда две версии нельзя запускать одновременно.

### Blue/Green / Canary (концептуально)
- **Blue/Green**: две среды, переключение трафика сервисом/ingress.
- **Canary**: маленькая доля трафика на новую версию, затем постепенное увеличение.

В чистом K8s canary делают через несколько Deployment/Ingress/controller; удобнее с Argo Rollouts/Flagger/service mesh.

---

## 3. kubectl: must-know

```bash
kubectl get pods -A
kubectl get pod -o wide
kubectl describe pod <pod>
kubectl logs <pod>
kubectl logs <pod> -c <container> --previous
kubectl exec -it <pod> -- sh
kubectl get events --sort-by=.metadata.creationTimestamp
kubectl explain deployment.spec.strategy
kubectl diff -f deploy.yaml
kubectl apply -f deploy.yaml
```

`kubectl describe` часто сразу показывает причину: image pull, probe failure, bad mount, insufficient resources.

---

## 4. Отладка по симптомам

### Pod Pending

```bash
kubectl describe pod <pod>
```
Причины:
- нет ресурсов на нодах;
- не проходит nodeSelector/affinity/taints;
- PVC Pending.

### ImagePullBackOff / ErrImagePull

Причины:
- неправильный image/tag;
- нет доступа к registry;
- опечатка в имени.

```bash
kubectl describe pod <pod>
kubectl get pod <pod> -o yaml | grep image:
```

### CrashLoopBackOff

Контейнер стартует и падает.

```bash
kubectl logs <pod> --previous
kubectl describe pod <pod>
kubectl get pod <pod> -o jsonpath='{.status.containerStatuses[0].lastState.terminated}'
```

Причины: ошибка приложения, плохой env/конфиг, нет зависимости, порт занят, неправильная команда.

### OOMKilled

```bash
kubectl describe pod <pod> | grep -i oom -C2
```
Причины: memory limit слишком мал, утечка памяти. Смотри `resources`, метрики, логи.

### Service не отвечает

Чеклист:
```bash
kubectl get pods -l app=api
kubectl get svc api -o wide
kubectl get endpoints api
kubectl describe svc api
kubectl logs <pod>
```

Проверить:
- labels/selector совпадают;
- Pod Ready;
- `targetPort` правильный;
- приложение слушает нужный порт.

### Ingress не работает

```bash
kubectl get ingress
kubectl describe ingress <name>
kubectl get svc
kubectl logs -n ingress-nginx deploy/ingress-nginx-controller
```

---

## 5. Полезные debug-приёмы

### Временный pod

```bash
kubectl run tmp --rm -it --image=curlimages/curl --restart=Never -- sh
# внутри: curl http://api.default.svc.cluster.local
```

### Проверка DNS

```bash
kubectl run dns --rm -it --image=busybox:1.36 --restart=Never -- nslookup kubernetes.default
```

### Копирование файлов

```bash
kubectl cp pod:/app/config.json ./config.json
```

### Порт-форвард

```bash
kubectl port-forward svc/api 8080:80
kubectl port-forward pod/my-pod 8080:8080
```

---

## 6. HPA (autoscaling) — база

**HPA** масштабирует replicas по метрикам (обычно CPU/memory/custom).

```bash
kubectl autoscale deployment api --cpu-percent=70 --min=2 --max=10
kubectl get hpa
```

Нужны `resources.requests` и metrics-server.

---

## 7. Типовые ошибки эксплуатации

- Нет `requests/limits` → нестабильное размещение и OOM.
- Нет probes → плохие rolling updates и "мёртвые" Pod в трафике.
- Использовать `latest` → непредсказуемый rollout.
- Секреты в ConfigMap/репозитории.
- Игнорировать `rollout status` и события.
- Деплоить без namespace/labels/owner-метаданных.

---

## Вопросы на собеседовании

1. **Как работает rolling update?**  
   Deployment постепенно создаёт новые Pod и удаляет старые по параметрам `maxSurge/maxUnavailable`.

2. **Как откатить деплой?**  
   `kubectl rollout undo deployment/<name>` (или на конкретную revision).

3. **Что делать при CrashLoopBackOff?**  
   Смотреть `describe`, `logs --previous`, exit code/reason, env, команду, probes, зависимости.

4. **Pod Pending — основные причины?**  
   Недостаточно ресурсов, taints/affinity, PVC не bound, проблемы scheduling.

5. **Почему сервис не получает трафик?**  
   Не совпал selector, Pod не Ready, неверный targetPort, endpoints пустые.

6. **Зачем readiness probe?**  
   Исключать неготовый Pod из балансировки, защищать rolling update.

7. **Что такое HPA?**  
   Автоматическое масштабирование числа реплик по метрикам.