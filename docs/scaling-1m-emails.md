# Scaling plan for 1 million emails per day

1 million emails per day is an average of about 12 emails per second. I would not size the system only for the average. A safer starting point is a 10x peak assumption, around 120 emails per second.

## Capacity model

- Average: 1,000,000 / 86,400 = 11.6 emails/sec.
- Peak target: 100 to 150 emails/sec.
- Lambda work time in the test is 2 seconds per message.
- Required concurrency at 120 emails/sec is roughly 240 concurrent message operations if processing one message at a time.

## Practical adjustments

1. Increase SES sending quota and sending rate before production load.
2. Raise `WorkerMaximumConcurrency` gradually after confirming SES limits.
3. Increase Lambda reserved concurrency above the SQS event source maximum concurrency.
4. Keep `BatchSize` between 5 and 10 initially. Increase only after measuring error rate and latency.
5. Process records with bounded concurrency if the report work becomes I/O bound.
6. Add dashboards for queue depth, Lambda errors, throttles, DLQ messages, SES bounces and SES complaints.
7. Use backpressure through SQS instead of letting API clients call SES directly.
8. For very high volume or strict reputation control, evaluate SES dedicated IP pools and warm-up.

## Operational approach

I would deploy with low maximum concurrency, watch SES delivery metrics and queue age, then increase concurrency in controlled steps. The main guardrail is not only Lambda capacity; it is SES reputation and account sending rate.

## Five-minute explanation

The API receives the report request and immediately sends it to SQS. This keeps the API fast and avoids coupling the caller to the email processing time. Lambda consumes the queue in batches and sends confirmation emails through SES. If SES fails or a payload is invalid, the failed message is retried by SQS and later moved to the DLQ after the configured receive count. For 1 million emails per day, I would scale by increasing the SQS-Lambda maximum concurrency and Lambda reserved concurrency, while coordinating the SES sending quota and sending rate. I would monitor queue age, DLQ depth, Lambda errors, SES bounces and complaints. The system scales horizontally through Lambda, but SES reputation and rate limits must be managed carefully.
