import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { SettingsPage } from '../../pages/SettingsPage';
import { BackendProvider } from '../../context/BackendContext';
import { MetricsProvider } from '../../context/MetricsContext';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';

const renderSettingsPage = () => {
  return render(
    <BrowserRouter>
      <BackendProvider>
        <MetricsProvider>
          <AuthProvider>
            <ThemeProvider>
              <SettingsPage />
            </ThemeProvider>
          </AuthProvider>
        </MetricsProvider>
      </BackendProvider>
    </BrowserRouter>
  );
};

describe('SettingsPage Component', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders essential settings sections cleanly', () => {
    renderSettingsPage();

    // Verify main page title and subtitle
    expect(screen.getByText('Dashboard Settings')).toBeInTheDocument();

    // Verify essential sections
    expect(screen.getByText('Host Connection')).toBeInTheDocument();
    expect(screen.getByText('User Account')).toBeInTheDocument();
    expect(screen.getByText('Interface Appearance')).toBeInTheDocument();
    expect(screen.getByText('Monitoring & Telemetry')).toBeInTheDocument();
    expect(screen.getByText('Process Safeguards & Filtering')).toBeInTheDocument();
    expect(screen.getByText('System Information')).toBeInTheDocument();
  });

  it('does NOT contain unnecessary developer testing elements', () => {
    renderSettingsPage();

    // Must not have the old "Test Ping" button
    expect(screen.queryByText('Test Ping')).not.toBeInTheDocument();

    // Must not have manual API Key / Bearer token input boxes
    expect(screen.queryByText('Protected Process Operations Authentication')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Enter API Key or session token...')).not.toBeInTheDocument();
    expect(screen.queryByText('API Key (x-api-key)')).not.toBeInTheDocument();

    // Must not expose Swagger docs or developer fallback auth notes
    expect(screen.queryByText('/api/docs')).not.toBeInTheDocument();
    expect(screen.queryByText(/fallback authentication is permitted for testing/i)).not.toBeInTheDocument();
  });

  it('allows toggling process safeguards and updates preferences', () => {
    renderSettingsPage();

    // Find the toggle for filtering Linux kernel threads
    const filterToggle = screen.getByText('Filter Out Linux Kernel Threads');
    expect(filterToggle).toBeInTheDocument();

    // Find the buttons for temperature units
    const fahrenheitBtn = screen.getByText('Fahrenheit (°F)');
    fireEvent.click(fahrenheitBtn);
    expect(localStorage.getItem('rpi_taskmgr_temp_unit')).toBe('fahrenheit');

    // Find the buttons for table density
    const compactBtn = screen.getByText('Compact View');
    fireEvent.click(compactBtn);
    expect(localStorage.getItem('rpi_taskmgr_table_density')).toBe('compact');
  });

  it('resets all preferences to default when Reset Defaults is clicked', () => {
    localStorage.setItem('rpi_taskmgr_temp_unit', 'fahrenheit');
    localStorage.setItem('rpi_taskmgr_table_density', 'compact');

    renderSettingsPage();

    const resetBtn = screen.getByText('Reset Defaults');
    fireEvent.click(resetBtn);

    expect(screen.getByText(/All dashboard preferences restored to factory defaults/i)).toBeInTheDocument();
    expect(localStorage.getItem('rpi_taskmgr_temp_unit')).toBeNull();
    expect(localStorage.getItem('rpi_taskmgr_table_density')).toBeNull();
  });
});
