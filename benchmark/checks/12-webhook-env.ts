// Imported first by the webhook spec, before the app module reads env.
process.env.ORDER_WEBHOOK_URL = 'http://127.0.0.1:4599/hook';
