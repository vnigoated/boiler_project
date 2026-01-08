import React, { useEffect } from 'react';

interface DatabaseCredentials {
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
}

interface DatabaseConnectionProps {
  onConnect: (credentials: DatabaseCredentials) => void;
  isConnected: boolean;
  isConnecting: boolean;
}

// This component no longer exposes a UI for entering credentials.
// On mount it automatically calls `onConnect` with preset connection
// values. The `password` field is intentionally left empty so the
// backend can supply the secret (from env/config/secret store) and
// the password is never shown or editable in the frontend.
export default function DatabaseConnection({ onConnect, isConnected, isConnecting }: DatabaseConnectionProps) {
  useEffect(() => {
    if (!isConnected && !isConnecting) {
      const creds: DatabaseCredentials = {
        host: 'localhost',
        port: '5432',
        database: 'SKODA',
        username: 'postgres',
        password: ''
      };
      onConnect(creds);
    }
    // We only want to attempt connect once on mount, eslint ignore is acceptable here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Do not render any input UI or password fields
  return null;
}