import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';

const region = process.env['AWS_REGION'] ?? 'ap-south-1';

async function main(): Promise<void> {
  const client = new STSClient({ region });
  try {
    const identity = await client.send(new GetCallerIdentityCommand({}));
    const account = identity.Account ?? '';
    const maskedAccount = account.length >= 4 ? `****${account.slice(-4)}` : 'unknown';
    const arnKind = identity.Arn?.split(':').slice(-1)[0] ?? 'unknown';

    console.log(
      JSON.stringify({
        authenticated: true,
        region,
        accountSuffix: maskedAccount,
        identity: arnKind,
      }),
    );
  } catch (err) {
    const name = err instanceof Error ? err.name : 'UnknownError';
    const message = err instanceof Error ? err.message : String(err);
    console.log(
      JSON.stringify({
        authenticated: false,
        region,
        errorName: name,
        message,
      }),
    );
    process.exitCode = 1;
  }
}

void main();
