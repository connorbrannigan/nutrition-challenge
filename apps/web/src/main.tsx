import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { StatusPage } from './StatusPage.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <StatusPage />
  </StrictMode>,
);
