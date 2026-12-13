import React from 'react';
import { AuthProvider } from '../context/AuthContext';
import { BackendProvider } from '../context/BackendContext';
import { MetricsProvider } from '../context/MetricsContext';
import { BluetoothProvider } from '../context/BluetoothContext';

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AuthProvider>
      <BackendProvider>
        <MetricsProvider>
          <BluetoothProvider>{children}</BluetoothProvider>
        </MetricsProvider>
      </BackendProvider>
    </AuthProvider>
  );
};
