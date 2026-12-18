import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';

let socketInstance = null;

export function getSocket() {
  const token = useAuthStore.getState().accessToken;
  if (!token) return null;

  if (!socketInstance) {
    const url = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5001';
    socketInstance = io(url, {
      auth: { token },
      autoConnect: true,
      reconnectionAttempts: 5,
    });
  } else if (socketInstance.auth?.token !== token) {
    socketInstance.auth = { token };
    if (socketInstance.connected) {
      socketInstance.disconnect().connect();
    }
  }

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
