import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getThemes, MonthlyTheme } from './api';
import { Context } from './Context';

// Asked once for the whole page, not once per banner
let current: Promise<MonthlyTheme | null> | null = null;

function getCurrentTheme() {
  if (!current) {
    // The site works without a theme, so a failure only hides the banner
    current = getThemes()
      .then((themes) => themes.current)
      .catch(() => null);
  }
  return current;
}

// The theme of the month, with a link to the dweets made for it.
// Shows nothing when there is no theme this month.
export const ThemeBanner: React.FC = () => {
  const [theme, setTheme] = useState<MonthlyTheme | null>(null);
  const [context] = useContext(Context);

  useEffect(() => {
    let mounted = true;
    getCurrentTheme().then((theme) => mounted && setTheme(theme));
    return () => {
      mounted = false;
    };
  }, []);

  if (!theme) {
    return null;
  }

  return (
    <div
      className="card text-center mb-3 px-3 theme-banner"
      style={{
        paddingTop: 4,
        paddingBottom: 4,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Link
        to={'/h/' + theme.hashtag + '/top'}
        style={{ fontWeight: 'bold', padding: '12px 16px 16px 16px' }}
      >
        {theme.title} #{theme.hashtag}
      </Link>
      {theme.description && (
        <div
          style={{
            color: context.theme.secondaryTextColor,
            padding: '0 16px 16px 16px',
            marginTop: -12,
          }}
        >
          {theme.description}
        </div>
      )}
      <div
        style={{
          background: context.theme.secondaryBackgroundColor,
          color: context.theme.secondaryTextColor,
          marginTop: -4,
          marginBottom: -4,
          marginLeft: -16,
          marginRight: -16,
          paddingTop: 4,
          paddingBottom: 4,
          paddingRight: 16,
          paddingLeft: 16,
          alignSelf: 'stretch',
          textAlign: 'center',
        }}
      >
        Theme challenge of the month
      </div>
    </div>
  );
};
