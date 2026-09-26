import { useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export const useAuthInterceptor = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // 1. INIETTA IL TOKEN AUTOMATICAMENTE IN OGNI CHIAMATA (Request Interceptor)
    const requestInterceptor = axios.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 2. GESTISCE GLI ERRORI 401 (Response Interceptor)
    const responseInterceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response && error.response.status === 401) {
          // Pulisce i dati di sessione
          localStorage.removeItem('access_token');
          localStorage.removeItem('token_type');
          localStorage.removeItem('user_role');
          localStorage.removeItem('token');
          localStorage.removeItem('user');

          // Reindirizza al login solo se non ci si trova già lì
          if (!window.location.pathname.includes('/login')) {
            navigate('/login');
          }
        }
        return Promise.reject(error);
      }
    );

    // Pulizia di entrambi gli intercettori allo smontaggio
    return () => {
      axios.interceptors.request.eject(requestInterceptor);
      axios.interceptors.response.eject(responseInterceptor);
    };
  }, [navigate]);
};