# Hearthline - AWS integration test report
Tested the app's real AWS code paths (AWS SDK v3, DynamoDB / S3 / SNS) against an **emulated AWS (moto)**, because the build sandbox cannot reach a real AWS account.
Re-run the same checks on YOUR account with `npm run verify` (see DEPLOY.md step 3).

| Check | Result |
|---|---|
| DynamoDB put / get / delete | PASS |
| DynamoDB conditional update blocks a second claim | PASS |
| S3 presigned upload + signed download (content matches) | PASS |
| SNS publish on critical need | PASS |
| App in AWS mode; `/api/aws-check` shows DynamoDB, S3, SNS connected | PASS |
| Posting needs sign-in (401 when signed out) | PASS |
| Post -> list -> claim -> double-claim 409 -> deliver -> double-deliver 409 | PASS |
| Profile saved and read back from DynamoDB | PASS |
| Photo upload to S3 and signed display | PASS |
| Ember assistant reply | PASS |
| Event stream logs DynamoDB, S3 and SNS operations | PASS |
| Real-time push (Server-Sent Events) on every change | PASS |

17 / 17 live checks passed + 5 / 5 verify-script checks passed.
Not testable here: real Google sign-in, Amazon Bedrock model call, real SNS email delivery, Elastic Beanstalk hosting. Each has a check in DEPLOY.md.
Bug found and fixed during this test: the IAM policy lacked `dynamodb:GetItem` (profile reads would have failed) and the checks' `s3:ListBucket` / `sns:GetTopicAttributes`; a failing SNS call no longer breaks posting.

## Photo upload tests (browser, real Chromium)
PASS: camera button uses the rear camera input; file button opens gallery/files; a 3.2 MP photo (1578 KB) is compressed to ~252 KB before upload; preview appears instantly;
form resets after posting; photo stored; a DIFFERENT signed-in volunteer sees the photo; tap opens full-size viewer, Esc closes it; volunteer can claim the request;
mobile (390 px) camera-photo post works with no sideways scrolling. AWS/S3 mode re-tested: 17/17 pass, non-image uploads rejected (400), tampered photo keys stripped.
Not testable here: a physical phone camera (the camera input is verified, not a real lens) and the browser-to-S3 CORS call on your real bucket.

## Google sign-in tests (stand-in Google server, real browser)
PASS: demo form disabled when Google is configured; forged state rejected; Continue with Google -> consent -> returns to the requested page; email lower-cased; Google photo shown in header; signed-in user can post; sign out works.
Not testable here: a real Google account login (needs your OAuth client + your Gmail as test user).
