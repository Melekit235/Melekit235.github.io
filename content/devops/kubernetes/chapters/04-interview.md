# 04. Kubernetes — вопросы и ответы для собеседования

## Архитектура

### 1. Что такое Kubernetes?
Оркестратор контейнеров, который поддерживает desired state: запускает, масштабирует, восстанавливает и обновляет приложения.

### 2. Роль kube-apiserver?
Единая точка входа в кластер. Принимает запросы (`kubectl`, контроллеры), валидирует, авторизует, сохраняет состояние в etcd.

### 3. Зачем etcd?
Хранит состояние кластера (источник истины). Потеря/повреждение etcd критична.

### 4. Что делает scheduler?
Выбирает подходящую node для Pod'а, который ещё не назначен, учитывая ресурсы и ограничения.

### 5. Что делает kubelet?
Агент на ноде: получает PodSpec от API Server и обеспечивает запуск/состояние контейнеров.

### 6. Что делает kube-proxy?
Обеспечивает сетевую маршрутизацию к Service (iptables/ipvs/eBPF в зависимости от реализации).

## Объекты

### 7. Pod vs Container?
Контейнер — процесс в runtime. Pod — Kubernetes-объект из 1+ контейнеров с общими network/volumes.

### 8. Почему обычно используют Deployment, а не Pod?
Deployment управляет репликами, обновлениями и rollback. "Голый" Pod не восстановится как управляемый workload.

### 9. ReplicaSet vs Deployment?
ReplicaSet поддерживает число реплик. Deployment управляет ReplicaSet и даёт стратегию обновления/историю.

### 10. Зачем Namespace?
Логическое разделение ресурсов, квоты, RBAC, имена в пределах кластера.

### 11. ConfigMap vs Secret?
ConfigMap — обычная конфигурация. Secret — чувствительные данные. Secret в etcd не "магически безопасен" без доп. мер (encryption/RBAC).

### 12. Зачем labels и selectors?
Labels идентифицируют объекты; selectors выбирают их (Service -> Pods, Deployment -> ReplicaSet/Pods).

## Сеть

### 13. Какие типы Service знаешь?
ClusterIP, NodePort, LoadBalancer, ExternalName, Headless.

### 14. Разница ClusterIP и NodePort?
ClusterIP доступен только внутри кластера. NodePort открывает порт на нодах для внешнего доступа.

### 15. Зачем Ingress?
L7-маршрутизация HTTP/HTTPS по host/path, TLS termination, единая точка входа.

### 16. Как работает DNS сервисов?
CoreDNS резолвит имена Service в ClusterIP; также доступны FQDN вида `svc.namespace.svc.cluster.local`.

### 17. Service есть, но трафик не идёт. Почему?
Selector не совпал, Pod не Ready, неверный targetPort, endpoints пустые, NetworkPolicy блокирует.

## Storage

### 18. Разница emptyDir и PVC?
`emptyDir` временный и живёт с Pod. PVC запрашивает персистентное хранилище.

### 19. PV vs PVC?
PV — ресурс хранения. PVC — запрос приложения. Binding связывает их.

### 20. Что такое StorageClass?
Описывает класс хранения и provisioner для динамического создания PV.

### 21. Когда нужен StatefulSet?
Для stateful-нагрузок: стабильные имена, сетевые identity, отдельные PVC на реплику.

## Деплой и эксплуатация

### 22. Что такое rolling update?
Постепенная замена старых Pod новыми без полного даунтайма (при правильных probes/настройках).

### 23. Зачем readinessProbe?
Чтобы Pod попадал в трафик только когда реально готов.

### 24. Зачем livenessProbe?
Чтобы перезапускать зависший/неживой контейнер.

### 25. Чем requests отличаются от limits?
Requests учитываются при scheduling. Limits ограничивают потребление; память сверх limit приводит к OOMKill.

### 26. Что такое OOMKilled?
Контейнер убит из-за превышения лимита памяти (или нехватки памяти на ноде в некоторых ситуациях).

### 27. Как откатить Deployment?
`kubectl rollout undo deployment/name` или на конкретную ревизию.

### 28. Что такое HPA?
Horizontal Pod Autoscaler — масштабирует количество реплик по метрикам.

### 29. Pod в Pending — что проверяешь?
`describe pod`: ресурсы, taints/tolerations, nodeSelector/affinity, PVC, события scheduler.

### 30. Pod в CrashLoopBackOff — что проверяешь?
`logs --previous`, `describe`, exit code, env/config/secrets, команду, probes, зависимости.

## Практические сценарии

### 31. Как безопасно выкатить новую версию?
Фиксированный image tag, rolling update, readiness probe, `rollout status`, мониторинг, план rollback.

### 32. Как ограничить доступ к Pod по сети?
NetworkPolicy (и поддерживающий CNI), плюс минимальные порты/namespace isolation.

### 33. Как дать приложению конфиг и секреты?
ConfigMap/Secret через env или volume; секреты не хранить в Git в открытом виде.

### 34. Как дебажить DNS в кластере?
Запустить временный pod (busybox/curl), проверить `nslookup`/`curl` по service name/FQDN, посмотреть CoreDNS.

### 35. Почему нельзя полагаться только на `latest`?
Нельзя воспроизвести релиз и понять, что именно запущено; rollback/аудит усложняются.