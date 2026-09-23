import { useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export const useAuthInterceptor = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response && error.response.status === 401) {
          // Pulisce i dati di autenticazione
          localStorage.removeItem('access_token');
          localStorage.removeItem('token_type');
          localStorage.removeItem('user_role');
          localStorage.removeItem('token');
          localStorage.removeItem('user');

          // Reindirizza al login se non ci si trova già
          if (!window.location.pathname.includes('/login')) {
            navigate('/login');
          }
        }
        return Promise.reject(error);
      }
    );

    // Pulizia dell'intercettore allo smontaggio
    return () => {
      axios.interceptors.response.eject(interceptor);
    };
  }, [navigate]);
};