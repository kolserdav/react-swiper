/******************************************************************************************
- Repository: https://github.com/kolserdav/react-swiper.git
- File name: index.tsx
- Author: Sergey Kolmiller
- Email: <kolserdav@conhos.ru>
- License: MIT
- License text: The code is distributed as is. There are no guarantees regarding the functionality of the code or parts of it.
- Copyright: kolserdav, All rights reserved (c)
- Create Date: Fri Sep 06 2024 18:44:44 GMT+0700 (Krasnoyarsk Standard Time)
 ******************************************************************************************/
import React, { useEffect, useRef, useState } from 'react';
import s from '@/styles/Home.module.css';
import ReactSwiper, { GetSwipeHandler, Swipe } from '@/src/Swiper';

const COUNT = 6;
const LAG = 25;

const getNext: GetSwipeHandler = async (old) => {
  // oxlint-disable-next-line typescript/no-explicit-any
  let id: any = old + 1;
  id = id <= COUNT ? id : 0;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        id,
        children: <h1>Test {id}</h1>,
      });
    }, LAG);
  });
};

const getPrevios: GetSwipeHandler = async (old) => {
  let id = old - 1;
  id = id >= 0 ? id : COUNT;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        id,
        children: <h1>Test {id}</h1>,
      });
    }, LAG);
  });
};

function App() {
  const [current, setCurrent] = useState<Swipe>();
  const [targetId, setTargetId] = useState<string>('0');
  const dotHandlerRef = useRef<((targetId: number) => Promise<void>) | undefined>(undefined);

  useEffect(() => {
    if (!current) {
      (async () => {
        const first = await getNext(-1);
        setCurrent(first);
        if (first?.id !== null && first?.id !== undefined) {
          setTargetId(String(first.id));
        }
      })();
    }
  }, [current]);

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTargetId(val);

    const parsed = parseInt(val, 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= COUNT) {
      await dotHandlerRef.current?.(parsed);
    }
  };

  return (
    <div className={s.container}>
      {current && (
        <ReactSwiper
          blockSwipe={false}
          defaultCurrent={current}
          getNext={getNext}
          getPrev={getPrevios}
          dotHandlerRef={dotHandlerRef}
          invitationAnimation
          className="card__content"
          dots={{
            list: [0, 1, 2, 3, 4, 5, 6],
            active: current.id || 1,
            inactive: false,
          }}
          durationAnimation={3000}
        />
      )}
      <div style={{ marginTop: '2rem', display: 'flex', gap: 8, alignItems: 'center' }}>
        <label htmlFor="swipe-id-input">Слайд ID:</label>
        <input
          id="swipe-id-input"
          type="number"
          min={0}
          max={COUNT}
          value={targetId}
          onChange={handleInputChange}
        />
      </div>
    </div>
  );
}

export default App;
