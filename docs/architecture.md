# Architecture

```mermaid
flowchart LR
    Client[Client / Report API Consumer] -->|POST /report-requests| Api[API Gateway REST API]
    Api -->|SendMessage| Queue[SQS ReportRequestQueue]
    Queue -->|Event source mapping| Lambda[ReportWorker Lambda]
    Lambda -->|SendEmail| SES[Amazon SES]
    Queue -->|after 3 failed receives| DLQ[SQS Dead Letter Queue]
    DLQ -->|ApproximateNumberOfMessagesVisible > 0| Alarm[CloudWatch Alarm]
    Alarm --> SNS[SNS Operations Topic]
    SES -->|bounce / complaint / delivery events| SNS
```

## Notes

- API Gateway writes directly to SQS. There is no producer Lambda in the hot path.
- SQS decouples request intake from email processing.
- Lambda uses partial batch response, so a failed record can be retried without replaying the whole batch.
- SES is called only from the worker Lambda role and scoped to the configured identity.
- X-Ray tracing is enabled on API Gateway and Lambda.
