const axios = require('axios');

function client(baseUrl, apiKey) {
  return axios.create({
    baseURL: baseUrl,
    headers: { apikey: apiKey },
    timeout: 15000,
  });
}

async function getConnectionState(instance) {
  const api = client(instance.base_url, instance.api_key);
  const { data } = await api.get(`/instance/connectionState/${instance.instance_name}`);
  return data;
}

async function sendPresence(instance, number) {
  const api = client(instance.base_url, instance.api_key);
  await api.post(`/chat/sendPresence/${instance.instance_name}`, {
    number,
    options: { presence: 'composing' },
  }).catch(() => {}); // presença é best-effort
}

async function sendText(instance, number, text) {
  const api = client(instance.base_url, instance.api_key);
  const { data } = await api.post(`/message/sendText/${instance.instance_name}`, {
    number,
    options: { delay: 0 },
    textMessage: { text },
  });
  return data;
}

async function sendMedia(instance, number, mediatype, mediaBase64, mimeType, caption) {
  const api = client(instance.base_url, instance.api_key);
  const { data } = await api.post(`/message/sendMedia/${instance.instance_name}`, {
    number,
    mediaMessage: {
      mediatype,
      media: mediaBase64,
      ...(mimeType && { mimetype: mimeType }),
      ...(caption && { caption }),
    },
  });
  return data;
}

module.exports = { getConnectionState, sendPresence, sendText, sendMedia };
