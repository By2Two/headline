import { CHARACTERS, HEADGEAR, OUTFITS, FACES, SKINS } from '../../shared/look.js';

const hex = (color) => `#${color.toString(16).padStart(6, '0')}`;

function Choice({ title, list, value, onPick, swatch }) {
  return (
    <section>
      <h3>{title}</h3>
      <div className="chips" role="radiogroup" aria-label={title}>
        {list.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={value === option.id}
            className={`chip ${value === option.id ? 'on' : ''}`}
            onClick={() => onPick(option.id)}
          >
            {swatch && <i style={{ background: hex(swatch(option)) }} />}
            {option.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function CharacterPicker({ value, onPick }) {
  return (
    <section>
      <h3>Character</h3>
      <div className="char-cards" role="radiogroup" aria-label="Character">
        {CHARACTERS.map((character) => (
          <button
            key={character.id}
            type="button"
            role="radio"
            aria-checked={value === character.id}
            className={`char-card ${value === character.id ? 'on' : ''}`}
            onClick={() => onPick(character.id)}
          >
            <b>{character.name}</b>
            <span>{character.desc}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function CharacterEditor({ look, onChange, hide = [] }) {
  const set = (field) => (id) => onChange({ ...look, [field]: id });
  const char = hide.includes('char') ? 'soldier' : look.char || 'soldier';
  const soldier = char === 'soldier';
  return (
    <div className="char-editor">
      {!hide.includes('char') && <CharacterPicker value={char} onPick={set('char')} />}
      {soldier && !hide.includes('head') && (
        <Choice title="Headgear" list={HEADGEAR} value={look.head} onPick={set('head')} />
      )}
      {soldier && (
        <Choice
          title="Outfit"
          list={OUTFITS}
          value={look.outfit}
          onPick={set('outfit')}
          swatch={(option) => option.suit}
        />
      )}
      {soldier && <Choice title="Face" list={FACES} value={look.face} onPick={set('face')} />}
      {char !== 'tree' && (
        <Choice
          title="Skin tone"
          list={SKINS}
          value={look.skin}
          onPick={set('skin')}
          swatch={(option) => option.color}
        />
      )}
    </div>
  );
}
