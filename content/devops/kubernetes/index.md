# Kubernetes (K8s)

Практический хаб по Kubernetes: архитектура, объекты, сеть, storage, деплой и отладка.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Архитектура и объекты](./chapters/01-architecture-objects.md) | control plane/node, Pod, Deployment, Service, ConfigMap/Secret, probes, requests/limits |
| [02. Сеть и storage](./chapters/02-networking-storage.md) | Service/DNS, Ingress, NetworkPolicy, PV/PVC/StorageClass, StatefulSet |
| [03. Деплой и отладка](./chapters/03-deploy-debug.md) | rolling update, rollout/undo, kubectl, типовые поломки, HPA |
| [04. Interview Q&A](./chapters/04-interview.md) | вопросы и ответы по Kubernetes |

## Быстрая шпаргалка

```bash
# Смотреть ресурсы
kubectl get pods -A
kubectl get deploy,svc,ingress
kubectl describe pod <pod>
kubectl get events --sort-by=.metadata.creationTimestamp

# Логи и доступ
kubectl logs <pod> --previous
kubectl exec -it <pod> -- sh
kubectl port-forward svc/api 8080:80

# Деплой
kubectl apply -f deploy.yaml
kubectl rollout status deployment/api
kubectl rollout undo deployment/api
```

## Базовый mental model

```text
YAML (desired state) -> API Server -> etcd
Scheduler выбирает node
kubelet на node запускает Pod
Controllers следят, чтобы фактическое состояние = желаемому
```

## Типовые проблемы

| Симптом | Где смотреть |
|---|---|
| Pending | `describe pod` (ресурсы, taints, PVC) |
| ImagePullBackOff | image/tag, registry auth |
| CrashLoopBackOff | `logs --previous`, env/команда/пробы |
| Service не отвечает | selector, endpoints, targetPort, readiness |
| Ingress 404 | host/path/service/port, ingress controller logs |

## Мини-чеклист

- [ ] Фиксированный image tag.
- [ ] readiness/liveness probes настроены.
- [ ] requests/limits заданы.
- [ ] ConfigMap/Secret отделены от образа.
- [ ] Есть rollback-план (`rollout undo`).