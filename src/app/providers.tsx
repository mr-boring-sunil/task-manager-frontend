import React from 'react';
import { AuthProvider } from '../context/AuthContext';
import { BackendProvider } from '../context/BackendContext';
import { MetricsProvider } from '../context/MetricsContext';
import { BluetoothProvider } from '../context/BluetoothContext';
import { RunsProvider } from '../context/RunsContext';

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AuthProvider>
      <BackendProvider>
        <MetricsProvider>
          <BluetoothProvider>
            <RunsProvider>{children}</RunsProvider>
          </BluetoothProvider>
        </MetricsProvider>
      </BackendProvider>
    </AuthProvider>
  );
};
