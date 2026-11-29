import { useEffect, useState } from 'react';
import { getGeminiConfig, type GeminiConfig } from '../lib/gemini';

/** The saved Gemini key/model (this device only), updating when Settings changes it. */
export function useGemini(): GeminiConfig | null {
  const [cfg, setCfg] = useState(getGeminiConfig);
  useEffect(() => {
    const on = () => setCfg(getGeminiConfig());
    window.addEventListener('hybrid:gemini', on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('hybrid:gemini', on);
      window.removeEventListener('storage', on);
    };
  }, []);
  return cfg;
}
