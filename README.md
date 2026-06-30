# AWS Report Mailer

Microservicio serverless para recibir solicitudes de generación de reportes, desacoplar el procesamiento con SQS y enviar una confirmación por correo usando Amazon SES.

Este repositorio cubre la sección AWS de la prueba técnica.

---

## Arquitectura

```mermaid
flowchart LR
    Client[Client] -->|POST /report-requests| Api[API Gateway REST API]
    Api -->|SendMessage| Queue[SQS ReportRequestQueue]
    Queue -->|batch trigger| Worker[Lambda ReportWorker]
    Worker -->|SendEmail| SES[Amazon SES]
    Queue -->|3 failed receives| DLQ[SQS DLQ]
    DLQ --> Alarm[CloudWatch Alarm]
    Alarm --> SNS[SNS / Email]
    SES -->|bounce, complaint, delivery| SNS
```

El diseño evita que el cliente espere el envío del correo. API Gateway deja el mensaje en SQS y responde `202 Accepted`. El worker procesa la cola, simula la tarea pesada y envía la confirmación con SES.

Archivo editable del diagrama:

```txt
./docs/architecture.drawio
```

---

## Servicios usados

- API Gateway REST API
- Amazon SQS
- AWS Lambda
- Amazon SES
- Amazon SNS
- Amazon CloudWatch
- AWS X-Ray
- AWS SAM

---

## Estructura

```txt
aws-report-mailer
│
├── template.yaml
├── package.json
├── src
│   ├── handler.js
│   ├── report-request-processor.js
│   ├── validation.js
│   ├── local-demo.js
│   └── email
│       └── ses-email-client.js
│
├── tests
│   ├── handler.test.js
│   └── processor.test.js
│
├── events
│   ├── api-request.json
│   └── sqs-event.json
│
└── docs
    ├── architecture.md
    ├── architecture.drawio
    ├── ses-production.md
    └── scaling-1m-emails.md
```

---

## Requisitos locales

- Node.js 20+
- AWS CLI configurado
- AWS SAM CLI
- Cuenta AWS con permisos para desplegar CloudFormation, API Gateway, SQS, Lambda, SES, SNS, CloudWatch e IAM

---

## Validación local

Las pruebas usan `node:test`, no llaman AWS y no requieren credenciales.

```bash
npm test
```

Ejecutar demo local sin SES real:

```bash
npm run demo
```

El demo usa un cliente de correo fake y muestra el payload que se enviaría a SES.

---

## Despliegue con SAM

Instalar dependencias:

```bash
npm install
```

Validar template:

```bash
sam validate --lint
```

Construir:

```bash
sam build
```

Desplegar:

```bash
sam deploy --guided \
  --parameter-overrides \
  SesIdentityName=example.com \
  SesFromEmail=no-reply@example.com \
  NotificationEmail=ops@example.com
```

Notas:

- `SesIdentityName` puede ser un dominio (`example.com`) o un correo verificado.
- `SesFromEmail` debe pertenecer a la identidad verificada.
- `NotificationEmail` recibe alarmas de DLQ y eventos SES; hay que confirmar la suscripción SNS.

---

## Uso de la API

Después del despliegue, SAM entrega un output llamado `ApiUrl`.

Ejemplo:

```bash
curl -X POST "https://API_ID.execute-api.REGION.amazonaws.com/prod/report-requests" \
  -H "Content-Type: application/json" \
  -d '{
    "requestId": "rpt-001",
    "destinationEmail": "student@example.com",
    "reportType": "academic-summary",
    "requestedBy": "qa.local",
    "metadata": {
      "period": "2026-06"
    }
  }'
```

Respuesta esperada:

```json
{
  "accepted": true
}
```

La respuesta confirma que la solicitud fue recibida y enviada a SQS. El envío del correo ocurre de forma asíncrona en Lambda.

---

## Payload esperado

```json
{
  "requestId": "rpt-001",
  "destinationEmail": "student@example.com",
  "reportType": "academic-summary",
  "requestedBy": "qa.local",
  "metadata": {
    "period": "2026-06"
  }
}
```

Campos:

| Campo | Requerido | Descripción |
|---|---:|---|
| `destinationEmail` | Sí | Correo destino para la confirmación. |
| `requestId` | No | Identificador externo de la solicitud. |
| `reportType` | No | Tipo de reporte solicitado. |
| `requestedBy` | No | Usuario o sistema que originó la solicitud. |
| `metadata` | No | Datos complementarios del reporte. |

---

## Manejo de errores

El worker usa respuesta parcial de lote (`ReportBatchItemFailures`). Si un mensaje falla, solo ese registro se marca para retry.

Flujo de fallo:

```txt
Lambda falla mensaje -> SQS reintenta -> maxReceiveCount=3 -> DLQ -> CloudWatch Alarm -> SNS
```

Los logs evitan imprimir el payload completo para no exponer correos o datos de negocio innecesarios.

---

## Seguridad

- API Gateway solo puede ejecutar `sqs:SendMessage` sobre la cola principal.
- Lambda solo tiene permisos sobre la cola principal y `ses:SendEmail` sobre la identidad configurada.
- No se guardan secretos en el código.
- SES usa Configuration Set para monitoreo de eventos.
- X-Ray está activo en API Gateway y Lambda.
- Los mensajes fallidos se aíslan en DLQ.

---

## SES para producción

Antes de enviar correos reales:

1. Verificar dominio o correo remitente en SES.
2. Confirmar registros DNS si se usa dominio.
3. Solicitar salida de sandbox SES.
4. Revisar cuota diaria y tasa máxima de envío.
5. Monitorear bounces y complaints con el Configuration Set.

Detalle en:

```txt
./docs/ses-production.md
```

---

## Monitoreo

El template crea:

- Alarma CloudWatch si la DLQ tiene mensajes visibles.
- SNS topic para alertas operativas.
- Configuration Set de SES con eventos hacia SNS.
- Trazas X-Ray para API Gateway y Lambda.

Métricas a revisar:

- `ApproximateNumberOfMessagesVisible` en SQS.
- `ApproximateAgeOfOldestMessage` en SQS.
- Errores y duración de Lambda.
- Throttles de Lambda.
- Bounces y complaints de SES.
- Mensajes visibles en DLQ.

---

## Optimización SQS - Lambda

Parámetros definidos en `template.yaml`:

```yaml
WorkerBatchSize: 5
WorkerMaximumConcurrency: 10
ReservedConcurrentExecutions: 50
```

El tamaño de lote y la concurrencia se dejan parametrizados para ajustar capacidad sin cambiar código.

---

## Escalamiento a 1 millón de correos diarios

Resumen corto:

- 1 millón/día equivale a ~12 correos/segundo promedio.
- Dimensionaría para picos de 100 a 150 correos/segundo.
- Aumentaría gradualmente la concurrencia máxima SQS-Lambda.
- Coordinaría el aumento con cuotas de SES.
- Monitorearía edad de cola, DLQ, errores Lambda, bounces y complaints.
- Usaría SQS como buffer natural para absorber picos.

Explicación completa:

```txt
./docs/scaling-1m-emails.md
```

---

## Decisiones técnicas

### API Gateway directo a SQS

Se evita una Lambda solo para recibir la solicitud. API Gateway envía el payload directamente a SQS y reduce costo, latencia y superficie de mantenimiento.

### SQS como buffer

El envío de correos no debe bloquear la API. SQS permite absorber picos, reintentos y desacoplar el intake del procesamiento.

### Lambda worker

Lambda procesa mensajes por lote, simula la generación del reporte y envía correo por SES. Si SES falla, el mensaje vuelve a SQS.

### DLQ

La DLQ separa mensajes que fallan repetidamente. Esto permite revisar casos de payload inválido, límites de SES o errores no recuperables.

### Configuration Set SES

El Configuration Set permite observar eventos de envío como entregas, rebotes, quejas y rechazos.

---

## Entregables incluidos

- `template.yaml` con infraestructura SAM.
- Código fuente Lambda en `src/`.
- Pruebas locales en `tests/`.
- Evento local SQS en `events/`.
- README con instrucciones y curl.
- Diagrama Mermaid y archivo `.drawio`.
- Guía SES producción.
- Guía de escalamiento para 1 millón de correos diarios.
