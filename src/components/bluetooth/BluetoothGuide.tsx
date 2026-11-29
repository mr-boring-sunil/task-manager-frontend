/**
 * Bluetooth Guide Component
 * Standalone step-by-step guide for pairing, connecting, and transferring files via Bluetooth.
 * Raspberry Pi Task Manager — Dashboard
 */

import React from 'react';
import { ArrowLeft, Bluetooth, Link, Send, ScanLine, Eye } from 'lucide-react';

interface BluetoothGuideProps {
  onClose: () => void;
}

export const BluetoothGuide: React.FC<BluetoothGuideProps> = ({ onClose }) => {
  return (
    <div className="space-y-6">
      {/* Header with Back button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <Bluetooth className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              How to Connect &amp; Transfer Files
            </h2>
            <p className="text-xs text-slate-400">
              Step-by-step instructions for pairing, connecting, and sending files over Bluetooth
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
      </div>

      {/* Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card-base p-5 space-y-2">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-mono uppercase">
            <ScanLine className="w-4 h-4" />
            <span>Step 1 · Discover</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-100">
            Find Nearby Bluetooth Devices
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Put your phone, laptop, speaker, or peripheral into Bluetooth pairing/discoverable
            mode, then click <strong className="text-slate-200">Scan for Devices</strong>.
          </p>
        </div>

        <div className="card-base p-5 space-y-2">
          <div className="flex items-center gap-2 text-sky-400 text-xs font-mono uppercase">
            <Eye className="w-4 h-4" />
            <span>Step 1b · Optional</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-100">
            Make Raspberry Pi Discoverable
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            If you want to initiate pairing or send files from your phone or PC to the Raspberry Pi,
            click <strong className="text-slate-200">Make Pi Discoverable</strong> in the adapter
            panel.
          </p>
        </div>

        <div className="card-base p-5 space-y-2">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-mono uppercase">
            <Link className="w-4 h-4" />
            <span>Step 2 · Pair Devices</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-100">
            Pair with the Target Device
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Click <strong className="text-indigo-400">Pair</strong> on the discovered device card
            and confirm the PIN/prompt on your target phone or PC. Once paired, smartphones and
            PCs connect on-demand automatically when sending files (no continuous connection needed).
          </p>
        </div>

        <div className="card-base p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase">
            <Send className="w-4 h-4" />
            <span>Step 3 · Transfer Files</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-100">
            Send &amp; Receive Files (OBEX)
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Sending to device:</strong> Click{' '}
            <strong className="text-indigo-400">Send File</strong> on any paired card and enter
            the file path on the Pi.<br />
            <strong className="text-slate-200">Receiving onto Pi:</strong> On your phone or PC,
            share a file via Bluetooth to <code className="text-sky-300">task-manager</code>. A confirmation
            pop-up will appear on your dashboard to <strong className="text-emerald-400">Accept</strong> or{' '}
            <strong className="text-rose-400">Reject</strong> the incoming file. Accepted files are saved to{' '}
            <strong className="text-slate-200">Received Files</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};
