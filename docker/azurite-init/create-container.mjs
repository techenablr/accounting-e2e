// Creates the blob container the backend writes uploads to (Azurite starts empty).
// Signs the request with the Azurite well-known development key, so no SDK is needed.
import { createHmac } from 'node:crypto';

const account = process.env.AZURITE_ACCOUNT ?? 'devstoreaccount1';
const key = process.env.AZURITE_KEY;
const endpoint = (process.env.AZURITE_BLOB_ENDPOINT ?? 'http://azurite:10000').replace(/\/$/, '');
const container = process.env.CONTAINER_NAME;
const version = '2021-08-06';

if (!key || !container) {
  console.error('AZURITE_KEY and CONTAINER_NAME are required.');
  process.exit(1);
}

async function createContainer() {
  const date = new Date().toUTCString();
  const stringToSign = [
    'PUT', '', '', '', '', '', '', '', '', '', '', '',
    `x-ms-date:${date}\nx-ms-version:${version}`,
    `/${account}/${account}/${container}\nrestype:container`,
  ].join('\n');
  const signature = createHmac('sha256', Buffer.from(key, 'base64')).update(stringToSign, 'utf8').digest('base64');
  return fetch(`${endpoint}/${account}/${container}?restype=container`, {
    method: 'PUT',
    headers: {
      'x-ms-date': date,
      'x-ms-version': version,
      Authorization: `SharedKey ${account}:${signature}`,
    },
  });
}

for (let attempt = 1; attempt <= 30; attempt++) {
  try {
    const response = await createContainer();
    if (response.status === 201 || response.status === 409) {
      console.log(`Container "${container}" ready (${response.status}).`);
      process.exit(0);
    }
    console.error(`Unexpected status ${response.status}: ${await response.text()}`);
    process.exit(1);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
console.error('Azurite did not become reachable.');
process.exit(1);
