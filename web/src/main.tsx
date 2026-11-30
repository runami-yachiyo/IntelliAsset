import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { MotionProvider } from './motion';
import { LanguageProvider, AuthProvider, AudioProvider } from './providers';
import './style.css';
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <AuthProvider>
      <AudioProvider>
        <BrowserRouter basename="/app">
          <MotionProvider>
            <App />
          </MotionProvider>
        </BrowserRouter>
      </AudioProvider>
    </AuthProvider>
  </LanguageProvider>,
);
