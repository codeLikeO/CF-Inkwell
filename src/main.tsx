import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

import App from './App';
import { PrivateLibrary } from './components/PrivateLibrary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PrivateLibrary><App /></PrivateLibrary>
  </React.StrictMode>,
);
