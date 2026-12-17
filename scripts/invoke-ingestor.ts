import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';

const region = process.env['AWS_REGION'] ?? 'ap-south-1';

async function resolveFunctionName(): Promise<string> {
  const argIdx = process.argv.indexOf('--function');
  if (argIdx !== -1 && process.argv[argIdx + 1]) {
    return process.argv[argIdx + 1]!;
  }
  if (process.env['INGESTOR_FUNCTION_NAME']) {
    return process.env['INGESTOR_FUNCTION_NAME'];
  }

  const outputsPath = path.resolve('infra/cdk-outputs.json');
  const raw = await readFile(outputsPath, 'utf8');
  const parsed = JSON.parse(raw) as Record<string, Record<string, string>>;
  const fnName = parsed['TurnBackStack']?.['IngestorFunctionName'];
  if (!fnName) {
    throw new Error(
      'Could not resolve IngestorFunctionName from --function, env, or infra/cdk-outputs.json',
    );
  }
  return fnName;
}

async function main(): Promise<void> {
  const functionName = await resolveFunctionName();
  const client = new LambdaClient({ region });
  const response = await client.send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: 'RequestResponse',
      Payload: Buffer.from(JSON.stringify({ source: 'manual-verification' })),
    }),
  );

  const payloadText = response.Payload ? Buffer.from(response.Payload).toString('utf8') : '{}';
  const payload = JSON.parse(payloadText) as unknown;

  if (response.FunctionError) {
    console.error('Lambda invocation returned FunctionError:', response.FunctionError, payload);
    process.exitCode = 1;
    return;
  }

  console.log(
    JSON.stringify({
      statusCode: response.StatusCode,
      functionName,
      region,
      result: payload,
    }),
  );
}

main().catch((err: unknown) => {
  console.error('Failed to invoke IngestorFunction:', err);
  process.exit(1);
});
