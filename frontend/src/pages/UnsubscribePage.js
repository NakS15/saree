import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';

export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ status: 'working', message: '' });

  useEffect(() => {
    api.post('/newsletter/unsubscribe', {
      type: params.get('type'), email: params.get('email'), token: params.get('token'),
    })
      .then((r) => setState({ status: 'done', message: r.data.message }))
      .catch((e) => setState({ status: 'error', message: e.response?.data?.message || 'Something went wrong. Please try again later.' }));
  }, [params]);

  return (
    <div className="page-container py-24 text-center max-w-lg">
      <p className="eyebrow mb-4">Email preferences</p>
      <h1 className="font-serif font-light text-4xl text-ink mb-4">
        {state.status === 'working' ? 'One moment…' : state.status === 'done' ? 'Done' : 'Link not valid'}
      </h1>
      <p className="text-gray-500 font-light mb-10">{state.message}</p>
      {params.get('type') === 'reminders' && state.status === 'done' && (
        <p className="text-sm text-gray-500 mb-8">You can turn them back on from your profile at any time.</p>
      )}
      <Link to="/" className="btn-primary inline-block">Back to the store</Link>
    </div>
  );
}
