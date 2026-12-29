import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import '@fontsource-variable/roboto-flex';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/fab/fab.js';
import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';

import App from './App';
import { PrivateLibrary } from './components/PrivateLibrary';
import { ThemeProvider } from './components/ThemeProvider';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider><PrivateLibrary><App /></PrivateLibrary></ThemeProvider>
  </React.StrictMode>,
);
