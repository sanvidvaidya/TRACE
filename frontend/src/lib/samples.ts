/** Sample files for the importer. Each one is small enough to read in a minute. */
export const SAMPLES: Array<{ id: string; label: string; hint: string; text: string }> = [
  {
    id: 'requirements',
    label: 'Requirements doc',
    hint: 'Plain English, the way a PM writes it',
    text: `# Checkout Revamp
Problem: 18% of carts are abandoned at payment, and support cannot see why orders fail.

1. The checkout must charge the card through the payments service and show a receipt.
   Given a valid card, when the customer pays, then a receipt is shown within 3 seconds.
   Owner: Payments team
2. Order history should load in real-time for every user.
3. The system shall keep a copy of every order in the orders database for 7 years.
   Given an order older than 7 years, when the retention job runs, then it is archived, not deleted.
   Owner: Finance
4. Failed payments must be retried automatically and must not need manual approval.
5. Refunds over $500 must be manually approved by a support lead.
   Given a $600 refund, when it is requested, then it waits for a support lead's approval.
   Owner: Support`,
  },
  {
    id: 'compose',
    label: 'Docker Compose',
    hint: 'Containers and what they depend on',
    text: `services:
  web:
    image: node:22
    depends_on: [orders, payments]
  orders:
    image: ghcr.io/acme/orders:1.4
    depends_on: [postgres, redis]
  payments:
    image: ghcr.io/acme/payments:2.1
    depends_on: [postgres]
  postgres:
    image: postgres:16
  redis:
    image: redis:7`,
  },
  {
    id: 'openapi',
    label: 'OpenAPI spec',
    hint: 'Endpoints, data models and auth',
    text: `openapi: 3.0.3
info: { title: Orders API, version: 1.4.0 }
security: [ { bearerAuth: [] } ]
paths:
  /orders:
    get:
      operationId: listOrders
      tags: [orders]
      summary: List a customer's orders
      responses:
        '200': { content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
    post:
      operationId: createOrder
      tags: [orders]
      summary: Place an order
      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
  /refunds:
    post:
      operationId: createRefund
      tags: [payments]
      summary: Refund a payment
      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Refund' } } } }`,
  },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    hint: 'Deployments, services and secrets',
    text: `apiVersion: apps/v1
kind: Deployment
metadata: { name: payments }
spec:
  template:
    metadata: { labels: { app: payments } }
    spec:
      containers:
        - name: payments
          image: ghcr.io/acme/payments:2.1
          envFrom: [ { secretRef: { name: stripe-keys } } ]
---
apiVersion: v1
kind: Service
metadata: { name: payments }
spec: { selector: { app: payments } }
---
apiVersion: v1
kind: Secret
metadata: { name: stripe-keys }`,
  },
  {
    id: 'terraform',
    label: 'Terraform',
    hint: 'Cloud resources and references',
    text: `resource "aws_db_instance" "orders" {
  engine = "postgres"
}

resource "aws_lambda_function" "payments" {
  environment {
    variables = { DB_HOST = aws_db_instance.orders.address }
  }
}

resource "aws_lb" "public" {}

resource "aws_lb_target_group_attachment" "payments" {
  target_group_arn = aws_lb.public.arn
  target_id        = aws_lambda_function.payments.arn
}`,
  },
];
