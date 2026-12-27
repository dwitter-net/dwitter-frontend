import React, { useState } from 'react';

interface Props {
  initialText: string;
  onSearch: (text: string) => void;
}

export const SearchBox: React.FC<Props> = ({ initialText, onSearch }) => {
  const [text, setText] = useState(initialText);
  return (
    <form
      className="card mb-3 p-3"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          onSearch(text.trim());
        }
      }}
    >
      <div className="input-group">
        <input
          type="search"
          className="form-control"
          aria-label="Search dweets"
          placeholder="Search code, titles, comments and authors"
          autoFocus={!initialText}
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="input-group-append">
          <button className="btn btn-primary" disabled={!text.trim()}>
            Search
          </button>
        </div>
      </div>
    </form>
  );
};
