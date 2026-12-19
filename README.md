# Hearthline - winter relief board (AWS: DynamoDB + S3 + SNS)
Run (Windows, Node 22+): `npm install` then `npm start` -> http://localhost:3000
No AWS needed: it starts in LOCAL demo mode (saves to data.json).

## Turn on AWS
1. Install AWS CLI, run `aws configure` (use an IAM user with CloudFormation/DynamoDB/S3/SNS access).
2. `aws cloudformation deploy --template-file template.yaml --stack-name hearthline --parameter-overrides AlertEmail=you@example.com --region ap-south-1`
3. `aws cloudformation describe-stacks --stack-name hearthline --query "Stacks[0].Outputs" --region ap-south-1`
4. Copy `.env.example` to `.env`, fill TABLE_NAME, BUCKET_NAME, TOPIC_ARN. Confirm the SNS email. Restart `npm start`.
The badge top-right shows AWS mode. Critical needs email volunteers via SNS; photos go to private S3 via presigned URLs.
