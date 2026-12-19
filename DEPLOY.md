# Hearthline — Deployment Guide (WeMakeDevs x AWS Winter Hacks)

Pages: `/` home · `/dashboard` · `/faq`. Backend: Node 22 + Express. AWS: DynamoDB, S3, SNS.

## 0. Test locally (no AWS needed)
```
npm install
npm start        # http://localhost:3000  (LOCAL demo mode)
```

## 1. Create the AWS resources (one command)
Install the AWS CLI, run `aws configure`, then:
```
aws cloudformation deploy --template-file template.yaml --stack-name hearthline ^
  --capabilities CAPABILITY_IAM --parameter-overrides AlertEmail=you@example.com --region ap-south-1
aws cloudformation describe-stacks --stack-name hearthline --region ap-south-1 --query "Stacks[0].Outputs"
```
(Use `\` instead of `^` on Mac/Linux.) Open the email from AWS and **confirm the SNS subscription**.
You get: TABLE_NAME, BUCKET_NAME, TOPIC_ARN, APP_POLICY_ARN.

## 2A. Deploy on Elastic Beanstalk (easiest)
1. Zip the project contents (not the parent folder): `package.json`, `server.js`, `Procfile`, `public/` at the zip root.
2. AWS Console → Elastic Beanstalk → Create application → Platform **Node.js 22** → Upload your zip → Create.
3. Configuration → Software → Environment properties, add:
   `AWS_REGION=ap-south-1`, `TABLE_NAME`, `BUCKET_NAME`, `TOPIC_ARN` (values from step 1).
4. IAM → Roles → `aws-elasticbeanstalk-ec2-role` → Attach policy: the `APP_POLICY_ARN` from step 1.
5. Open the environment URL. The dashboard shows DynamoDB / S3 / SNS as **connected**.

## 2B. Deploy on an EC2 server (alternative)
Launch Ubuntu, attach an IAM role with the AppPolicy, open port 80/22, then:
```
sudo apt update && sudo apt install -y nodejs npm nginx && sudo npm i -g pm2
unzip hearthline.zip && cd hearthline && npm install
export AWS_REGION=ap-south-1 TABLE_NAME=... BUCKET_NAME=... TOPIC_ARN=...
pm2 start server.js --name hearthline && pm2 save
```
Point nginx `proxy_pass http://localhost:3000;` on port 80.

## 3. Verify
- Dashboard badge/lights are green. Post a **critical** need → you receive the SNS email.
- Upload a photo → it appears on the card (private S3 via presigned URL).
- Claim → Mark delivered → "people helped" increases.

## Troubleshooting
- Lights show "fallback": an env variable is missing, or the policy is not attached.
- Photo upload fails: CORS is set by the template; confirm BUCKET_NAME is correct.
- Clean up after the hackathon: `aws cloudformation delete-stack --stack-name hearthline` (empty the bucket first).

## 4. Sign-in ("Continue with Google") and the Ember AI assistant
Sign-in works in two modes:
- **Demo mode (default):** no keys needed. The sign-in page asks for any name + email. Good for judges to try instantly.
- **Real Google sign-in:** Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID (Web).
  Authorized redirect URI: `https://YOUR-SITE-URL/auth/google/callback`. Then add these environment properties
  (Elastic Beanstalk → Configuration → Software, or `.env` locally):
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BASE_URL=https://YOUR-SITE-URL`, `SESSION_SECRET=<any long random text>`.

Ember assistant:
- Works out of the box with a built-in brain (answers from live board data).
- To power it with **Amazon Bedrock**: AWS Console → Bedrock → Model access → enable a model (e.g. an Anthropic Claude or Amazon Nova model),
  then set `BEDROCK_MODEL_ID` to that model's ID (use the exact ID shown in the console for your region).
  The AppPolicy from the template already allows `bedrock:InvokeModel`. The chat header then shows "Amazon Bedrock".

## Pages
`/` home · `/dashboard` · `/faq` · `/signin` · `/profile` · logo at `/logo.svg`

---
# Final checklist (do in this order)
1. `npm install` and `npm start` locally -> open http://localhost:3000 (demo mode).
2. Deploy the stack (step 1 above). Copy the 4 outputs.
3. **Verify AWS from your PC:** copy `.env.example` to `.env`, fill AWS_REGION, TABLE_NAME, BUCKET_NAME, TOPIC_ARN, then run
   `npm run verify`. You should see PASS on DynamoDB, S3 and SNS (and an email "Hearthline verify" once you confirmed the subscription).
4. Deploy to Elastic Beanstalk (step 2A), set the same environment properties, attach the policy (APP_POLICY_ARN).
5. Open `https://YOUR-SITE/api/aws-check` - it must show `"dynamodb":true,"s3":true,"sns":true`. The dashboard lights turn green.
6. Optional: Google sign-in and Bedrock (step 4). With `BEDROCK_MODEL_ID` set, `npm run verify` also tests the model.

## Real-time
The dashboard and home page update instantly through Server-Sent Events (`/api/stream`); a 15-second refresh is the fallback.
This works on a single Elastic Beanstalk instance (the hackathon setup). For many instances you would add a shared pub/sub (e.g. SNS/SQS or ElastiCache).

## Cost / cleanup
Everything is pay-per-use. After the hackathon: `aws cloudformation delete-stack --stack-name hearthline` (empty the S3 bucket first) and terminate the Beanstalk environment.

---
# Photos (camera or files) - how it works
- On the dashboard form there are two buttons: **take photo** (opens the phone camera) and **choose file** (gallery / files / desktop).
- The photo is shrunk on the device (max 1600 px, JPEG) before upload, so a 4 MB phone photo uploads as ~250 KB, even on slow mobile data.
- Volunteers see the photo on the request card; tapping it opens a full-size viewer (Esc or tap to close).
- **With AWS (production):** photos go to your private S3 bucket through a short-lived presigned link and are shown through signed links. Set `BUCKET_NAME` (step 3). The template already sets the bucket CORS.
- **Without S3 (local demo):** photos are saved in the `uploads/` folder next to `server.js`.
  On Elastic Beanstalk that disk is temporary, so ALWAYS set `BUCKET_NAME` in production.
- Only JPEG / PNG / WebP / GIF are accepted; other types and tampered photo names are rejected.
- Camera access needs HTTPS on phones. Elastic Beanstalk gives HTTP by default: add an HTTPS listener (Load balancer -> port 443 with a free ACM certificate) or put CloudFront in front. `localhost` works without HTTPS.


> Real Google sign-in (your own Gmail): follow **GOOGLE-SIGNIN-SETUP.md** (step-by-step, with troubleshooting). The login flow is protected with a state check, safe redirects and Secure cookies on HTTPS.
