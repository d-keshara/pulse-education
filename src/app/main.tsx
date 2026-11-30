import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@demo/shell/styles.css';
import '@demo/shell/light.css';
import './app.css';
import './theme.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
