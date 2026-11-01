// The BullMQ queue — the contract between the API process and the worker.
//
// The API process adds jobs to this queue; the worker process consumes them.
// Neither process imports the other. The queue name ('document-processing')
// and the job shape ({ documentId }) are the only things they must agree on.
// Redis is the broker that holds the queue between them.
const { Queue } = require('bullmq');
const { createRedisConnection } = require('../config/redis');

const documentQueue = new Queue('document-processing', {
  connection: createRedisConnection(),
});

async function addDocumentJob(documentId) {
  return documentQueue.add('process-document', { documentId });
}

module.exports = { documentQueue, addDocumentJob };
