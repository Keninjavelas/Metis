'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState('openai');
  const [isSaved, setIsSaved] = useState(false);

  // Load existing settings from browser storage on page load
  useEffect(() => {
    const savedKey = localStorage.getItem('metis_api_key');
    const savedProvider = localStorage.getItem('metis_provider');
    if (savedKey) setApiKey(savedKey);
    if (savedProvider) setProvider(savedProvider);
  }, []);

  const handleSave = () => {
    localStorage.setItem('metis_api_key', apiKey);
    localStorage.setItem('metis_provider', provider);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleClear = () => {
    localStorage.removeItem('metis_api_key');
    localStorage.removeItem('metis_provider');
    setApiKey('');
    setIsSaved(false);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="max-w-3xl mx-auto p-12 space-y-10"
    >
      <div className="space-y-3">
        <motion.h1 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1, duration: 0.5 }}
          className="text-4xl font-display font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60"
        >
          AI & Security Settings
        </motion.h1>
        <p className="text-secondary/80 text-lg">
          Your API keys are stored <strong>exclusively</strong> in your browser's local storage. 
          They are never sent to our database or logged by our servers.
        </p>
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="glass-panel p-8 space-y-8 relative overflow-hidden group"
      >
        {/* Subtle decorative glow */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-indigo-500/20 blur-[80px] rounded-full group-hover:bg-indigo-500/30 transition-all duration-700 pointer-events-none" />

        <div className="space-y-6 relative z-10">
          <div className="space-y-2">
            <label className="block text-sm font-bold tracking-wide text-white/80 uppercase">AI Provider</label>
            <select 
              value={provider} 
              onChange={(e) => setProvider(e.target.value)}
              className="w-full p-4 rounded-xl border border-white/10 bg-black/40 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 backdrop-blur-md transition-all appearance-none"
            >
              <option value="openai">OpenAI (GPT-4)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="gemini">Google Gemini</option>
              <option value="ollama">Ollama (Local - No Key)</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-bold tracking-wide text-white/80 uppercase">API Key</label>
            <input
              type="password"
              placeholder="sk-... or API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full p-4 rounded-xl border border-white/10 bg-black/40 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 backdrop-blur-md transition-all placeholder:text-white/20"
            />
            {provider === 'ollama' && (
              <motion.p 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="text-sm text-green-400 mt-2 flex items-center gap-2"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                </span>
                Ollama runs locally. No API key required.
              </motion.p>
            )}
          </div>
        </div>

        <div className="flex gap-4 relative z-10 border-t border-white/10 mt-8 pt-8">
          <button 
            onClick={handleSave}
            className="btn-primary flex-1 py-4 text-base"
          >
            Save Key Securely
          </button>
          <button 
            onClick={handleClear}
            className="btn-secondary px-8 py-4 bg-white/5 border-white/10 text-white/80 hover:bg-white/10 hover:text-white transition-all rounded-xl font-bold"
          >
            Clear
          </button>
        </div>

        {isSaved && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm flex items-center gap-3 relative z-10"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            Settings saved securely in your browser memory!
          </motion.div>
        )}
      </motion.div>

      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4, duration: 0.5 }}
        className="text-sm text-secondary/60 flex items-start gap-3 p-6 rounded-xl bg-white/[0.02] border border-white/5"
      >
        <span className="text-indigo-400">💡</span>
        <p>
          <strong>Pro Tip:</strong> If you leave this blank, Metis will gracefully fall back to the workspace's system API key if configured by an administrator.
        </p>
      </motion.div>
    </motion.div>
  );
}
