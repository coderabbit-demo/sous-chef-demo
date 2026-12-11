---
id: erp-order-gateway
paths:
  - 'app/erp/**'
  - 'app/orders.py'
  - 'app/server.py'
---

Review each new order-write path for use of `OrderGateway.submit`. The gateway owns allowed account scope, idempotency, inventory reservation, and audit recording. Point out the missing behavior on the exact call site when a feature writes around the gateway. Link to the sponsor's gateway guidance in the linked shared repository when the source is available.
