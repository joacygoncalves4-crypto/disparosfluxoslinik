import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({ baseURL: '/api' });

api.interceptors.response.use(
  r => r,
  err => {
    const msg = err?.response?.data?.error || err.message || 'Erro desconhecido';
    toast.error(msg);
    return Promise.reject(err);
  }
);

export default api;
