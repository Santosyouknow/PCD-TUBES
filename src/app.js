import React from 'react';
import HDRImageCreator from './HDRImageCreator.js';
import { Toaster } from 'react-hot-toast';
import './index.css';

function App() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Toaster position="top-right" />
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-bold text-gray-900">HDR Image Creator</h1>
          <p className="text-sm text-gray-500">Create stunning HDR images from multiple exposures</p>
        </div>
      </header>
      
      <main className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <HDRImageCreator />
      </main>
      
      <footer className="bg-white border-t border-gray-200 mt-8">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8 text-center text-sm text-gray-500">
          <p> {new Date().getFullYear()} HDR Image Creator. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

export default App;