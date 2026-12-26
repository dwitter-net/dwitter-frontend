import React from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { pageMaxWidth } from './Context';

export const NotFound: React.FC = () => (
  <div style={{ display: 'flex', justifyContent: 'center' }}>
    <Helmet>
      <title>Page not found</title>
    </Helmet>
    <div style={{ maxWidth: pageMaxWidth, flex: 1, padding: 16 }}>
      <div className="card p-3 text-center">
        <p style={{ fontWeight: 'bold' }}>Page not found</p>
        <p className="mb-0">
          There is nothing at this address. Go to the{' '}
          <Link to="/">front page</Link>.
        </p>
      </div>
    </div>
  </div>
);
