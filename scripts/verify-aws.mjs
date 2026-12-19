// Run: npm run verify   (uses the same env vars as the server)
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
const { AWS_REGION, TABLE_NAME, BUCKET_NAME, TOPIC_ARN, BEDROCK_MODEL_ID } = process.env;
if (!AWS_REGION || !TABLE_NAME) { console.log("Set AWS_REGION, TABLE_NAME, BUCKET_NAME, TOPIC_ARN in .env first."); process.exit(1); }
let fails = 0; const run = async (name, fn) => { const t = Date.now(); try { await fn(); console.log(`PASS  ${name} (${Date.now() - t}ms)`); } catch (e) { fails++; console.log(`FAIL  ${name} -> ${e.name}: ${e.message}`); } };
const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION })), id = "verify#" + Date.now();
await run("DynamoDB put + get", async () => { await db.send(new PutCommand({ TableName: TABLE_NAME, Item: { id, kind: "verify", status: "open" } })); const r = await db.send(new GetCommand({ TableName: TABLE_NAME, Key: { id } })); if (r.Item?.id !== id) throw new Error("item not found"); });
await run("DynamoDB conditional update (claim guard)", async () => { const u = () => db.send(new UpdateCommand({ TableName: TABLE_NAME, Key: { id }, UpdateExpression: "SET #s = :c", ConditionExpression: "#s = :o", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":c": "claimed", ":o": "open" } })); await u(); let blocked = false; try { await u(); } catch { blocked = true; } if (!blocked) throw new Error("second claim was not blocked"); });
await run("DynamoDB delete", () => db.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { id } })));
if (BUCKET_NAME) await run("S3 presigned upload + download", async () => { const s3 = new S3Client({ region: AWS_REGION, forcePathStyle: !!process.env.AWS_ENDPOINT_URL }), Key = "verify/" + Date.now(); const put = await fetch(await getSignedUrl(s3, new PutObjectCommand({ Bucket: BUCKET_NAME, Key, ContentType: "text/plain" }), { expiresIn: 60 }), { method: "PUT", headers: { "Content-Type": "text/plain" }, body: "hearthline" }); if (!put.ok) throw new Error("upload " + put.status); const got = await (await fetch(await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET_NAME, Key }), { expiresIn: 60 }))).text(); if (got !== "hearthline") throw new Error("content mismatch"); await s3.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key })); });
else console.log("SKIP  S3 (BUCKET_NAME not set)");
if (TOPIC_ARN) await run("SNS publish (check your email)", () => new SNSClient({ region: AWS_REGION }).send(new PublishCommand({ TopicArn: TOPIC_ARN, Subject: "Hearthline verify", Message: "AWS check passed." })));
else console.log("SKIP  SNS (TOPIC_ARN not set)");
if (BEDROCK_MODEL_ID) await run("Bedrock Converse (Ember)", () => new BedrockRuntimeClient({ region: AWS_REGION }).send(new ConverseCommand({ modelId: BEDROCK_MODEL_ID, messages: [{ role: "user", content: [{ text: "Say hi in 3 words." }] }] })));
else console.log("SKIP  Bedrock (BEDROCK_MODEL_ID not set; Ember uses its built-in brain)");
console.log(fails ? `\n${fails} check(s) FAILED` : "\nAll AWS checks passed"); process.exit(fails ? 1 : 0);
