'use client';
import SplitterLogo from '@/components/ui/SplitterLogo';
import ProtectedImage from '@/components/ui/ProtectedImage';


import { Sun, Moon } from 'lucide-react';
import React, { useState } from 'react';
import { useTheme } from '@/components/ui/theme-provider';
import '../styles/SignupPage.css';
import '../styles/Account.css';
import { authApi, setApiBase, getCurrentInstance } from '@/lib/api';
import { generateKeyPair, storeKeyPair, exportRecoveryFile } from '@/lib/crypto';

import LockIcon from '@/components/ui/LockIcon';

import { servers as SERVERS } from '@/lib/servers';

function SignupHelp({title,message}) {
  return <details className="account-help"><summary>{title}</summary><p>{message}</p></details>;
}

export default function SignupPage({ onNavigate, updateUserData, setIsAuthenticated }) {
  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === 'dark';
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    server: typeof window !== 'undefined' ? getCurrentInstance().domain : 'splitter-1',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    displayName: '',
    bio: '',
    avatar: '👤'
  });
  const [keyPair, setKeyPair] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [passwordStrength, setPasswordStrength] = useState(0);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [servers] = useState(() => {
    const instance = getCurrentInstance();
    if (!instance.domain || SERVERS.some(server => server.name === instance.domain)) return SERVERS;
    return [...SERVERS,{name:instance.domain,location:new URL(instance.url).host,category:'Custom server'}];
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });

    // Check password strength
    if (name === 'password') {
      let strength = 0;
      if (value.length >= 8) strength++;
      if (/[A-Z]/.test(value)) strength++;
      if (/[a-z]/.test(value)) strength++;
      if (/[0-9]/.test(value)) strength++;
      if (/[^A-Za-z0-9]/.test(value)) strength++;
      setPasswordStrength(strength);
    }
  };

  const handleServerChange = (e) => {
    const serverName = e.target.value;
    setFormData({ ...formData, server: serverName });
    setApiBase(serverName); // Switch API to this instance
  };

  const handleGenerateDID = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const newKeyPair = await generateKeyPair();
      setKeyPair(newKeyPair);
      // Store the key pair for this session

    } catch (err) {
      setError('Failed to generate cryptographic keys. Please try again.');
      console.error('Key generation error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadRecovery = async () => {
    if (!keyPair || !formData.username) return;

    try {
      const passphrase = window.prompt('Set a recovery file passphrase (at least 12 characters).');
      const normalizedPassphrase = passphrase?.trim();
      await exportRecoveryFile(keyPair, formData.username, formData.server, normalizedPassphrase);
    } catch (err) {
      setError(err.message || 'Failed to create recovery file');
    }
  };

  const getPasswordStrengthColor = () => {
    if (passwordStrength <= 1) return '#ff4444';
    if (passwordStrength <= 2) return '#ffaa00';
    if (passwordStrength <= 3) return '#ffff00';
    return '#00ff00';
  };

  const getPasswordStrengthText = () => {
    if (passwordStrength <= 1) return 'Weak';
    if (passwordStrength <= 2) return 'Fair';
    if (passwordStrength <= 3) return 'Good';
    return 'Strong';
  };

  const validateStep2 = () => {
    if (!formData.username || formData.username.length < 3) {
      setError('Username must be at least 3 characters');
      return false;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(formData.username)) {
      setError('Username can only contain letters, numbers, and underscores');
      return false;
    }
    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setError('Please enter a valid email address');
      return false;
    }
    if (!formData.password || formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return false;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return false;
    }
    return true;
  };

  const nextStep = async () => {
    setError(null);
    if (step === 2 && !validateStep2()) {
      return;
    }

    // Auto-generate encryption keys when moving to step 3 if they don't exist
    // This ensures ALL users have E2E encryption keys
    if (step === 2 && !keyPair) {
      setIsLoading(true);
      try {
        const newKeyPair = await generateKeyPair();
        setKeyPair(newKeyPair);

        console.log('Auto-generated encryption keys for E2E messaging');
      } catch (err) {
        console.error('Failed to auto-generate keys:', err);
        setError('Failed to generate encryption keys. Please try again.');
        setIsLoading(false);
        return;
      } finally {
        setIsLoading(false);
      }
    }

    setStep(step + 1);
    window.scrollTo(0,0);
  };

  const prevStep = () => {
    setError(null);
    setStep(step - 1);
    window.scrollTo(0,0);
  };

  const submitSignup = async () => {
    const normalizedUsername = (formData.username || '').trim();
    const normalizedEmail = (formData.email || '').trim();
    const normalizedDisplayName = (formData.displayName || '').trim();

    if (!normalizedUsername || normalizedUsername.length < 3 || normalizedUsername.length > 50) {
      setError('Username must be between 3 and 50 characters');
      return;
    }

    if (!formData.displayName) {
      setError('Please enter a display name');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Register with backend - include DID if generated, otherwise backend auto-generates
      const registrationData = {
        username: normalizedUsername,
        email: normalizedEmail,
        password: formData.password,
        display_name: normalizedDisplayName,
        bio: (formData.bio || '').trim(),
        instance_domain: formData.server
      };

      // Always include encryption keys (auto-generated if user didn't manually generate DID)
      // This ensures E2E encryption works for ALL new users
      if (keyPair) {
        registrationData.did = keyPair.did;
        registrationData.public_key = keyPair.publicKeyBase64;
        registrationData.encryption_public_key = keyPair.encryptionPublicKeyBase64;
      } else {
        // This should never happen now due to auto-generation, but handle gracefully
        console.warn('⚠️ No keyPair found during signup - this should not happen!');
        setError('Encryption keys missing. Please refresh and try again.');
        setIsLoading(false);
        return;
      }

      const result = await authApi.register(registrationData, avatarFile || undefined);
      localStorage.setItem('user', JSON.stringify(result.user));
      storeKeyPair(keyPair);

      // Move to success step
      setStep(5);

      // Redirect to login after success
      setTimeout(() => {
        onNavigate('login');
      }, 2000);

    } catch (err) {
      console.error('Registration error:', err);
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="signup-container">
      <div className="signup-box">
        <div className="signup-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <button
              className="signup-back-btn"
              onClick={step > 1 && step < 5 ? prevStep : () => onNavigate('landing')}
            >
              ← Back
            </button>
            <SplitterLogo/>
            <button
              onClick={toggleTheme} title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"} aria-label="Toggle color theme" className="account-theme">
              {isDarkMode ? <Sun size={18}/> : <Moon size={18}/>}
            </button>
          </div>
          <h1 className="signup-title">Create Your Identity</h1>
          <p className="signup-subtitle">Set up your decentralized account</p>
        </div>

        {error && (
          <div style={{
            background: 'rgba(255, 68, 68, 0.1)',
            border: '1px solid #ff4444',
            color: '#ff4444',
            padding: '12px',
            borderRadius: '8px',
            marginBottom: '16px'
          }}>
            {error}
          </div>
        )}

        {/* Progress Bar */}
        <div className="signup-progress">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${(step / 4) * 100}%` }}
            />
          </div>
          <p className="account-progress">{step <= 4 ? 'Step ' + step + ' of 4' : 'Complete'}</p>
        </div>

        {/* Step 1: Select Server */}
        {step === 1 && (
          <>
            <div className="signup-form">
              <h2 className="step-title">Select Your Server</h2>
              <p>Your account lives here. You can follow people on other connected servers.</p>
              {servers.map(server => (
                <label className="server-choice" key={server.name}>
                  <input type="radio" name="server" value={server.name} checked={formData.server === server.name}
                    onChange={handleServerChange}/>
                  <span><strong>{server.name}</strong><small>{server.category} · {server.location}</small></span>
                </label>
              ))}
              <button className="btn-primary full-width" disabled={!formData.server} onClick={nextStep}>
                Continue with {formData.server || 'selected server'} →
              </button>
              <button className="account-link" onClick={()=>onNavigate('instances')}>Use a custom server</button>
            </div>
          </>
        )}

        {/* Step 2: Account Credentials */}
        {step === 2 && (
          <>
            {/* Walkthrough for Password */}
            <SignupHelp
              storageKey="signup-password-walkthrough-v1"
              title="Secure Your Account"
              message={`Your password is the primary way to access your account. Choose a strong password that:

• Is at least 8 characters long
• Combines uppercase and lowercase letters
• Includes numbers and special characters
• Is unique to this account

Use a password manager to keep a copy of your password.`}
              position="right"
            />

            <div className="signup-form">
              <h2 className="step-title">Account Credentials</h2>

              <div className="form-group">
                <label htmlFor="username">Username:</label>
                <input
                  id="username"
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleInputChange}
                  placeholder="your_username"
                  className="form-input"
                  autoComplete="username"
                />
                <small>This will be your public handle (letters, numbers, underscores)</small>
              </div>

              <div className="form-group">
                <label htmlFor="email">Email:</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="you@example.com"
                  className="form-input"
                  autoComplete="email"
                />
                <small>For account recovery and notifications</small>
              </div>

              <div className="form-group">
                <label htmlFor="password">Password:</label>
                <input
                  id="password"
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="••••••••"
                  className="form-input"
                  autoComplete="new-password"
                />
                {formData.password && (
                  <div style={{ marginTop: '8px' }}>
                    <div style={{
                      height: '4px',
                      background: isDarkMode ? '#333' : '#e0e0e0',
                      borderRadius: '2px',
                      overflow: 'hidden'
                    }}>
                      <div style={{
                        width: `${(passwordStrength / 5) * 100}%`,
                        height: '100%',
                        background: getPasswordStrengthColor(),
                        transition: 'all 0.3s'
                      }} />
                    </div>
                    <small style={{ color: getPasswordStrengthColor() }}>
                      Password strength: {getPasswordStrengthText()}
                    </small>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password:</label>
                <input
                  id="confirmPassword"
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  placeholder="••••••••"
                  className="form-input"
                  autoComplete="new-password"
                />
                {formData.confirmPassword && formData.password !== formData.confirmPassword && (
                  <small style={{ color: '#ff4444' }}>Passwords do not match</small>
                )}
                {formData.confirmPassword && formData.password === formData.confirmPassword && formData.password && (
                  <small style={{ color: '#00ff00' }}>✓ Passwords match</small>
                )}
              </div>

              <div className="form-buttons">
                <button
                  className="btn-secondary"
                  onClick={prevStep}
                >
                  ← Back
                </button>
                <button
                  className="btn-primary"
                  onClick={nextStep}
                >
                  Next →
                </button>
              </div>
            </div>
          </>
        )}

        {/* Step 3: Generate DID (Optional) */}
        {step === 3 && (
          <>
            {/* Walkthrough for DID */}
            <SignupHelp
              storageKey="signup-did-walkthrough-v1"
              title="Decentralized Identity"
              message={`A DID (Decentralized Identity) is a cryptographic key pair that provides advanced security benefits:

What it is:
• A unique identifier that you own and control
• Uses public-key cryptography for authentication
• Cannot be revoked or taken away by any server

How it helps:
• Stronger security than passwords alone
• Prove your identity across different servers
• Sign posts cryptographically to prevent tampering
• Move between servers while keeping your identity

This is optional - you can always add it later. If you generate it now, download the recovery file to keep it safe.`}
              position="right"
            />

            <div className="signup-form">
              <h2 className="step-title">Decentralized Identity</h2>
              <div className="security-banner" style={{
                background: 'rgba(0, 217, 255, 0.1)',
                border: '1px solid var(--accent-1)',
                borderRadius: '8px',
                padding: '12px',
                marginBottom: '16px'
              }}>
                <span>ℹ️</span>
                <p style={{ margin: '4px 0 0 0', fontSize: '14px' }}>
                  Generate a DID for enhanced security with cryptographic authentication.
                  This is <strong>optional</strong> - you can still use password login.
                </p>
              </div>

              {!keyPair ? (
                <div className="form-group">
                  <p className="form-description">
                    Your decentralized identifier (DID) will be generated using WebCrypto and stored securely on your device.
                  </p>
                  <button
                    className="btn-generate"
                    onClick={handleGenerateDID}
                    disabled={isLoading}
                    style={{
                      width: '100%',
                      padding: '14px',
                      background: 'var(--accent-1)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#000',
                      fontWeight: '600',
                      cursor: 'pointer',
                      marginBottom: '12px'
                    }}
                  >
                    {isLoading ? 'Generating...' : 'Generate Decentralized Identity'}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={nextStep}
                    style={{ width: '100%' }}
                  >
                    Skip - Use Password Only →
                  </button>
                </div>
              ) : (
                <div className="did-display">
                  <div className="did-section" style={{ marginBottom: '16px' }}>
                    <label style={{ color: 'var(--accent-1)', fontWeight: '600' }}>Your DID (Public):</label>
                    <div className="did-box" style={{
                      background: 'rgba(0, 255, 136, 0.1)',
                      border: '1px solid var(--accent-1)',
                      borderRadius: '8px',
                      padding: '12px',
                      marginTop: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <code style={{ fontSize: '12px', wordBreak: 'break-all' }}>{keyPair.did}</code>
                      <button
                        className="copy-btn"
                        onClick={() => navigator.clipboard.writeText(keyPair.did)}
                        style={{
                          background: 'none',
                          border: '1px solid var(--accent-1)',
                          color: 'var(--accent-1)',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          marginLeft: '8px'
                        }}
                      >
                        Copy
                      </button>
                    </div>
                  </div>

                  <div className="did-section" style={{ marginBottom: '16px' }}>
                    <label style={{ color: isDarkMode ? '#888' : '#555' }}>Private Key:</label>
                    <div className="did-box locked" style={{
                      background: isDarkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)',
                      border: isDarkMode ? '1px solid #444' : '1px solid #ddd',
                      borderRadius: '8px',
                      padding: '12px',
                      marginTop: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <code>••••••••••••••••••••••••••••••••</code>
                      <span className="lock-icon"><LockIcon size={12} style={{ marginRight: '4px' }} />Stored Securely</span>
                    </div>
                  </div>

                  <div className="security-banner" style={{
                    background: 'rgba(255, 170, 0, 0.1)',
                    border: '1px solid #ffaa00',
                    borderRadius: '8px',
                    padding: '12px',
                    marginBottom: '16px'
                  }}>
                    <span>⚠️</span>
                    <p style={{ margin: '4px 0 0 0', fontSize: '14px' }}>
                      Download your recovery file! If you lose this device, you'll need it to recover your DID.
                    </p>
                  </div>

                  <button
                    className="btn-recovery"
                    onClick={handleDownloadRecovery}
                    disabled={!formData.username}
                    style={{
                      width: '100%',
                      padding: '12px',
                      background: 'rgba(255, 170, 0, 0.2)',
                      border: '1px solid #ffaa00',
                      borderRadius: '8px',
                      color: '#ffaa00',
                      fontWeight: '600',
                      cursor: formData.username ? 'pointer' : 'not-allowed',
                      marginBottom: '16px'
                    }}
                  >
                    Download Recovery File
                  </button>
                </div>
              )}

              <div className="form-buttons">
                <button
                  className="btn-secondary"
                  onClick={prevStep}
                >
                  ← Back
                </button>
                {keyPair && (
                  <button
                    className="btn-primary"
                    onClick={nextStep}
                  >
                    Next →
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {/* Step 4: Profile Setup */}
        {step === 4 && (
          <div className="signup-form">
            <h2 className="step-title">Complete Your Profile</h2>
            <div className="form-group">
              <label htmlFor="displayName">Display Name:</label>
              <input
                id="displayName"
                type="text"
                name="displayName"
                value={formData.displayName}
                onChange={handleInputChange}
                placeholder="Your Full Name"
                className="form-input"
              />
              <small>This is how others will see you</small>
            </div>

            <div className="form-group">
              <label htmlFor="bio">Bio (Optional):</label>
              <textarea
                id="bio"
                name="bio"
                value={formData.bio}
                onChange={handleInputChange}
                placeholder="Tell us about yourself..."
                className="form-textarea"
                rows="4"
              />
            </div>

            <div className="form-group">
              <label htmlFor="avatar">Profile Photo (Optional):</label>
              <input
                id="avatar"
                type="file"
                accept="image/png, image/jpeg, image/gif"
                className="form-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 5 * 1024 * 1024) {
                    setError('Avatar image must be 5MB or smaller');
                    return;
                  }
                  setAvatarFile(file);
                  setAvatarPreview(URL.createObjectURL(file));
                }}
              />
              {avatarPreview && (
                <ProtectedImage
                  src={avatarPreview}
                  alt="Avatar preview"
                  style={{ width: '72px', height: '72px', borderRadius: '50%', objectFit: 'cover', marginTop: '8px' }}
                />
              )}
            </div>

            <div className="account-summary" style={{
              background: 'rgba(0, 217, 255, 0.1)',
              border: '1px solid var(--accent-1)',
              borderRadius: '8px',
              padding: '16px',
              marginBottom: '16px'
            }}>
              <h4 style={{ margin: '0 0 12px 0', color: 'var(--accent-1)' }}>Account Summary</h4>
              <p style={{ margin: '4px 0', fontSize: '14px' }}>
                <strong>Server:</strong> {formData.server}
              </p>
              <p style={{ margin: '4px 0', fontSize: '14px' }}>
                <strong>Username:</strong> @{formData.username}
              </p>
              <p style={{ margin: '4px 0', fontSize: '14px' }}>
                <strong>Email:</strong> {formData.email}
              </p>
              <p style={{ margin: '4px 0', fontSize: '14px' }}>
                <strong>DID:</strong> {keyPair ? 'Generated' : 'Auto-generated on server'}
              </p>
              <p style={{ margin: '4px 0', fontSize: '14px' }}>
                <strong>Auth:</strong> Password {keyPair ? '+ DID Challenge' : 'only'}
              </p>
            </div>

            <div className="form-group">
              <p>You can choose who sees each post before you publish it.</p>
            </div>

            <div className="form-buttons">
              <button
                className="btn-secondary"
                onClick={prevStep}
              >
                ← Back
              </button>
              <button
                className={`btn-primary ${!formData.displayName || isLoading ? 'disabled' : ''}`}
                onClick={submitSignup}
                disabled={!formData.displayName || isLoading}
              >
                {isLoading ? 'Creating Account...' : 'Create Account ✓'}
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Success */}
        {step === 5 && (
          <div className="signup-form">
            <div className="signing-complete" style={{ textAlign: 'center', padding: '40px 0' }}>
              <div className="success-icon" style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                background: 'var(--accent-1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 20px',
                fontSize: '40px'
              }}>✓</div>
              <h3 style={{ color: 'var(--accent-1)', marginBottom: '8px' }}>Account Created!</h3>
              <p style={{ color: isDarkMode ? '#888' : '#555' }}>Welcome to Splitter, @{formData.username}</p>
              <p style={{ color: isDarkMode ? '#666' : '#999', marginTop: '8px', fontSize: '14px' }}>
                Server: {formData.server}
              </p>
              <p style={{ color: isDarkMode ? '#666' : '#999', marginTop: '16px' }}>Redirecting to login...</p>
            </div>
          </div>
        )}

        {/* Link to login */}
        {step < 5 && (
          <div style={{ textAlign: 'center', marginTop: '16px' }}>
            Already have an account?{' '}
            <button
              onClick={() => onNavigate('login')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-1)',
                cursor: 'pointer',
                textDecoration: 'underline'
              }}
            >
              Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
