/******************************************************************************************
- Repository: https://github.com/kolserdav/react-swiper.git
- File name: Swiper.tsx
- Author: Sergey Kolmiller
- Email: <kolserdav@conhos.ru>
- License: MIT
- License text: The code is distributed as is. There are no guarantees regarding the functionality of the code or parts of it.
- Copyright: kolserdav, All rights reserved (c)
- Create Date: Fri Sep 06 2024 18:44:44 GMT+0700 (Krasnoyarsk Standard Time)
 ******************************************************************************************/
import React, {
  useMemo,
  useState,
  useRef,
  createRef,
  RefObject,
  useEffect,
  TouchEvent,
  Fragment,
  MouseEventHandler,
  useCallback,
} from 'react';
import clsx from 'clsx';
import * as _s from './Swiper.module.css';
import SwiperButton from './SwiperButton';

const s: Record<string, string> = _s as any;

/**
- Time to miliseconds of change animation by card left value
 */
export const SWIPE_TRANSITION_TIMEOUT = 400;

/**
- Minimum swipe speed regardless of distance
 */
export const SWIPE_ON_EVENT_SPEED = 0.5;

/**
- One of swipe card
 */
export interface Swipe {
  id: number | null;
  nextRef?: RefObject<HTMLButtonElement | HTMLDivElement | undefined>;
  closeRef?: RefObject<HTMLButtonElement | HTMLDivElement | undefined>;
  children: React.ReactElement | React.ReactElement[];
}

/**
- Callback for get next or previous card content
 */
export type GetSwipeHandler = (oldId: number) => Promise<Swipe>;

/**
- One of swipe card internal
 */
interface SwipeFull extends Swipe {
  type: 'next' | 'current' | 'prev';
  offset?: number;
}

/**
- Event touch name
 */
type TouchName = 'onTouchMove' | 'onTouchStart' | 'onTouchEnd';

/**
- Props of Swiper component
 */
export interface SwiperProps {
  /**
- Current card content
   */
  height?: number;

  /**
- Current card content
   */
  defaultCurrent: Swipe;

  /**
- Get next card handler
   */
  getNext: GetSwipeHandler;

  /**
- Get previous card handler
   */
  getPrev: GetSwipeHandler;

  /**
- Class name for content block
   */
  className?: string;

  /**
- invitation animation
   */
  invitationAnimation?: boolean;

  /**
- On swipe callback
   */
  onSwipe?: (currentId: number | null | undefined) => void;

  /**
- Auto slide if provieded
   */
  durationAnimation?: number;

  /**
- Blocked swipe event
   */
  blockSwipe?: boolean;

  /**
- Show dots
   */
  dots?: {
    inactive: boolean;
    list: number[];
    active: number;
  };

  /**
- Makes dark colors as light
   */
  darkTheme?: boolean;
}

/**
- Get default swipe with random id
 */
const getDefaultSwipe = (): Swipe => ({
  id: Math.ceil(Math.random() * 1000) * -1,
  children: <div />,
});

const refs: {
  [key: number]: RefObject<HTMLDivElement | null>;
} = {};

let startClientX: number;
let startClientY: number;
let lastLeft: number;
let animated = false;
let startTime = new Date().getTime();

/**
- Swiper component
 */
export default function ReactSwiper(props: SwiperProps): React.ReactElement {
  const {
    defaultCurrent,
    getNext,
    getPrev,
    onSwipe,
    className,
    invitationAnimation,
    durationAnimation,
    blockSwipe,
    dots,
    darkTheme,
    height: __height,
  } = props;

  const [current, setCurrent] = useState<Swipe>();
  const [prev, setPrev] = useState<Swipe>();
  const [next, setNext] = useState<Swipe>();
  const [prePrev, setPrePrev] = useState<Swipe>();
  const [postNext, setPostNext] = useState<Swipe>();
  const [loadedSwipes, setLoadedSwipes] = useState<Record<number, Swipe>>({});
  const [jumpRange, setJumpRange] = useState<{ minIdx: number; maxIdx: number } | null>(null);
  const [windowWidth, setWindowWidth] = useState<number>(0);
  const [height, setHeight] = useState<number>(__height || 0);
  const [width, setWidth] = useState<number>(0);
  const [_left, _setLeft] = useState<number>(0);
  const [left, setLeft] = useState<number>(0);
  const [isMobile, setIsMobile] = useState<boolean>();
  const [load, setLoad] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const initializedDefaultIdRef = useRef<number | null | undefined>(undefined);

  const cacheSwipe = useCallback((item?: Swipe) => {
    if (!item || item.id === null || item.id === undefined) {
      return;
    }
    setLoadedSwipes((prevCache) =>
      prevCache[item.id!] === item ? prevCache : { ...prevCache, [item.id!]: item }
    );
  }, []);

  useEffect(() => {
    cacheSwipe(defaultCurrent);
    cacheSwipe(current);
    cacheSwipe(prev);
    cacheSwipe(next);
    cacheSwipe(prePrev);
    cacheSwipe(postNext);
  }, [cacheSwipe, defaultCurrent, current, prev, next, prePrev, postNext]);

  const activeCurrent = current || defaultCurrent;
  const activeCurrentId = activeCurrent?.id ?? 0;
  const dotList = dots?.list;
  const currentDotIndex =
    dotList && activeCurrent.id !== null && activeCurrent.id !== undefined
      ? dotList.indexOf(activeCurrent.id)
      : -1;

  /**
   * Build visible slots: either full intermediate track during dot jump or standard 3 cards
   */
  const swipes = useMemo<SwipeFull[]>(() => {
    const resolveSwipeById = (id: number, fallbackType: 'prev' | 'current' | 'next'): Swipe => {
      if (current?.id === id) return current;
      if (prev?.id === id) return prev;
      if (next?.id === id) return next;
      if (prePrev?.id === id) return prePrev;
      if (postNext?.id === id) return postNext;
      if (loadedSwipes[id]) return loadedSwipes[id];
      if (defaultCurrent?.id === id) return defaultCurrent;

      // Empty placeholder slot for unloaded intermediate cards during dot navigation
      return {
        id,
        children: <div />,
      };
    };

    if (dotList && dotList.length > 0 && currentDotIndex !== -1 && jumpRange !== null) {
      const startIdx = Math.max(0, jumpRange.minIdx - 1);
      const endIdx = Math.min(dotList.length - 1, jumpRange.maxIdx + 1);
      const result: SwipeFull[] = [];

      for (let i = startIdx; i <= endIdx; i++) {
        const slotId = dotList[i];
        const offset = i - currentDotIndex;
        const type: 'prev' | 'current' | 'next' =
          offset < 0 ? 'prev' : offset > 0 ? 'next' : 'current';
        const baseSwipe = resolveSwipeById(slotId, type);

        result.push({
          ...baseSwipe,
          id: slotId,
          type,
          offset,
        });
      }

      return result;
    }

    const p = prev || getDefaultSwipe();
    const c = current || defaultCurrent;
    const n = next || getDefaultSwipe();

    return [
      { ...p, type: 'prev', offset: -1 },
      { ...c, type: 'current', offset: 0 },
      { ...n, type: 'next', offset: 1 },
    ];
  }, [
    dotList,
    currentDotIndex,
    jumpRange,
    current,
    prev,
    next,
    prePrev,
    postNext,
    loadedSwipes,
    defaultCurrent,
  ]);

  /**
- Get new or exists ref by id
   */
  const getRef = (id: number): (typeof refs)[0] => {
    refs[id] = refs[id] ? refs[id] : createRef<HTMLDivElement>();
    return refs[id];
  };

  /**
- Set to cards classes for in animation
   */
  const setGoClassHandler = useCallback(
    (_next?: Swipe, _prev?: Swipe): void => {
      const targets = [
        getRef(_next?.id || next?.id || 0).current,
        getRef(_prev?.id || prev?.id || 0).current,
        getRef(current?.id || 0).current,
      ];

      if (dotList && currentDotIndex !== -1 && jumpRange !== null) {
        const startIdx = Math.max(0, jumpRange.minIdx - 1);
        const endIdx = Math.min(dotList.length - 1, jumpRange.maxIdx + 1);
        for (let i = startIdx; i <= endIdx; i++) {
          const el = getRef(dotList[i]).current;
          if (el) targets.push(el);
        }
      }

      targets.forEach((el) => el?.classList.add(s.go));
      setTimeout(() => {
        targets.forEach((el) => el?.classList.remove(s.go));
      }, SWIPE_TRANSITION_TIMEOUT);
    },
    [current?.id, next?.id, prev?.id, dotList, currentDotIndex, jumpRange]
  );

  /**
- Set to cards classes for out animation
   */
  const setBackClassHandler = useCallback((): void => {
    getRef(next?.id || 0).current?.classList.add(s.back);
    getRef(prev?.id || 0).current?.classList.add(s.back);
    getRef(current?.id || 0).current?.classList.add(s.back);
    setTimeout(() => {
      getRef(next?.id || 0).current?.classList.remove(s.back);
      getRef(prev?.id || 0).current?.classList.remove(s.back);
      getRef(current?.id || 0).current?.classList.remove(s.back);
    }, SWIPE_TRANSITION_TIMEOUT);
  }, [current?.id, next?.id, prev?.id]);

  /**
- Wait helper
   */
  const wait = async (miliseconds: number): Promise<void> => {
    await new Promise((resolve) => {
      setTimeout(() => {
        resolve(0);
      }, miliseconds);
    });
  };

  /**
- Set pre previos or post next values
   */
  const setPreValues = useCallback(
    (_p: Swipe | undefined, _n: Swipe | undefined): void => {
      if (_p && _p.id !== null && _p.id !== undefined) {
        getPrev(_p.id).then((d) => {
          setPrePrev(d);
          cacheSwipe(d);
        });
      }
      if (_n && _n.id !== null && _n.id !== undefined) {
        getNext(_n.id).then((d) => {
          setPostNext(d);
          cacheSwipe(d);
        });
      }
    },
    [getNext, getPrev, cacheSwipe]
  );

  const goSwipeBack = useCallback(() => {
    setBackClassHandler();
    setLeft(0);
    setLoad(false);
  }, [setBackClassHandler]);

  const startSwipe = useCallback(
    (_next: Swipe | undefined, _prev: Swipe | undefined, __left: number) => {
      setGoClassHandler(_next, _prev);
      setLeft(__left);
    },
    [setGoClassHandler]
  );

  const endSwipe = useCallback(
    ({
      _prev,
      _current,
      _next,
    }: {
      _prev: Swipe | undefined;
      _current: Swipe | undefined;
      _next: Swipe | undefined;
    }) => {
      setLeft(0);
      setPrev(_prev);
      setCurrent(_current);
      setNext(_next);
    },
    []
  );

  const goSwipe = useCallback(
    async (
      {
        newNext,
        newPrev,
        coeff,
      }: {
        newPrev: Swipe | undefined;
        newNext: Swipe | undefined;
        coeff: 1 | -1;
      },
      _next: Swipe | undefined,
      _prev: Swipe | undefined
    ) => {
      if (_next?.id === null || _prev?.id === null) {
        goSwipeBack();
        return 1;
      }
      if (onSwipe !== undefined) {
        onSwipe(_next?.id || _prev?.id);
      }
      startSwipe(_next, _prev, windowWidth * coeff);
      await wait(SWIPE_TRANSITION_TIMEOUT);
      endSwipe({ _prev: newPrev, _current: _next || _prev, _next: newNext });
      return 0;
    },
    [endSwipe, goSwipeBack, onSwipe, startSwipe, windowWidth]
  );

  /**
- Run swipe animation
   */
  const swipe = useMemo(
    () =>
      async ({
        _lastLeft,
        _next,
        _prev,
        speed,
      }: {
        _lastLeft: number;
        _next: Swipe | undefined;
        _prev: Swipe | undefined;
        speed?: number;
      }): Promise<1 | 0> => {
        setLoad(true);
        if (
          Math.abs(_lastLeft) > width / 3 ||
          (speed !== undefined && speed > SWIPE_ON_EVENT_SPEED)
        ) {
          if (_lastLeft < 0) {
            await goSwipe({ newPrev: current, newNext: postNext, coeff: -1 }, _next, undefined);
          } else {
            await goSwipe({ newPrev: prePrev, newNext: current, coeff: 1 }, undefined, _prev);
          }
        } else {
          goSwipeBack();
        }
        setLoad(false);
        return 0;
      },
    [current, goSwipeBack, width, prePrev, postNext, goSwipe]
  );

  /**
- Touch event handler
   */
  const onTouchHandler = useMemo(
    () =>
      async (name: TouchName, e: TouchEvent): Promise<void> => {
        const { touches } = e;
        const clientX = touches[0]?.clientX;
        const clientY = touches[0]?.clientY;
        startClientX = startClientX || 0;
        startClientY = startClientY || 0;
        let absX = 0;
        let absY = 0;
        switch (name) {
          case 'onTouchStart':
            startClientX = clientX;
            startClientY = clientY;
            lastLeft = _left;
            startTime = new Date().getTime();
            break;
          case 'onTouchMove':
            if (!blockSwipe) {
              absY = Math.abs(startClientY - clientY);
              absX = Math.abs(startClientX - clientX);
              if (absX > absY) {
                lastLeft = _left - (startClientX - clientX);
                setLeft(lastLeft);
              }
            }
            break;
          case 'onTouchEnd':
            if (!blockSwipe) {
              await swipe({
                _lastLeft: lastLeft,
                speed: Math.abs(lastLeft / (new Date().getTime() - startTime)),
                _next: next,
                _prev: prev,
              });
            }
            break;
          default:
        }
      },
    [_left, blockSwipe, swipe, next, prev]
  );

  /**
- Touch event wrapper
   */
  const onTouchWrapper =
    (name: TouchName): ((event: TouchEvent<HTMLDivElement>) => void) =>
    (e): void => {
      onTouchHandler(name, e);
    };

  /**
- On next or previous button click handler
   */
  const clickHandler = useMemo(
    () =>
      (origin: 'next' | 'prev'): (() => Promise<1 | 0>) => {
        const isNext = origin === 'next';
        return async (): Promise<1 | 0> => {
          const coeff = isNext ? -1 : 1;
          const leftVal = width * coeff;
          if (isNext) {
            setGoClassHandler();
          } else {
            setBackClassHandler();
          }
          await wait(SWIPE_TRANSITION_TIMEOUT);
          await swipe({
            _lastLeft: leftVal,
            _next: next,
            _prev: prev,
          });
          return 0;
        };
      },
    [setBackClassHandler, setGoClassHandler, swipe, width, next, prev]
  );

  /**
- Wrapper for next button click handler
   */
  const clickNextHandler = clickHandler('next');

  /**
- Wrapper for previous button click handler
   */
  const clickPrevHandler = clickHandler('prev');

  /**
- optional animation handler
   */
  const infitationAnimationHandler = useCallback(
    async (shift: number): Promise<void> => {
      if (shift < 0) {
        setGoClassHandler();
      } else {
        setBackClassHandler();
      }
      setLeft(shift);
      await wait(SWIPE_TRANSITION_TIMEOUT);
      if (shift < 0) {
        setBackClassHandler();
      } else {
        setGoClassHandler();
      }
      setLeft(0);
      await wait(SWIPE_TRANSITION_TIMEOUT);
    },
    [setBackClassHandler, setGoClassHandler]
  );

  /**
- Initial start cards
   */
  const setStartCards = useCallback(async (): Promise<void> => {
    const startId = defaultCurrent.id || 0;
    const _n = await getNext(startId);
    const _p = await getPrev(startId);
    setCurrent(defaultCurrent);
    setPrev(_p);
    setNext(_n);
    cacheSwipe(defaultCurrent);
    cacheSwipe(_p);
    cacheSwipe(_n);
    initializedDefaultIdRef.current = defaultCurrent.id;
    setLoad(false);
  }, [defaultCurrent, getNext, getPrev, cacheSwipe]);

  /**
- Invitation animation
   */
  const startInvitationAnimation = useCallback(
    async (_prev: Swipe, _next: Swipe): Promise<void> => {
      if (_prev.id) {
        await infitationAnimationHandler(windowWidth / 5.5);
      }
      if (_next.id) {
        await infitationAnimationHandler((windowWidth / 5.5) * -1);
      }
    },
    [infitationAnimationHandler, windowWidth]
  );

  /**
- Handler on click by dot with intermediate empty-slot fly-through
   */
  const clickDotHandler: MouseEventHandler<HTMLDivElement> = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async (e: any) => {
      if (load || blockSwipe) {
        return;
      }

      const { target } = e;
      const tabindex = target?.getAttribute('tabindex');
      const targetId = parseInt(tabindex, 10);
      if (Number.isNaN(targetId)) {
        return;
      }

      const fromId = activeCurrentId;
      if (fromId === targetId) {
        return;
      }

      setLoad(true);

      try {
        if (dotList && dotList.length > 0 && currentDotIndex !== -1) {
          const targetIdx = dotList.indexOf(targetId);
          if (targetIdx !== -1 && targetIdx !== currentDotIndex) {
            const stepDir = targetIdx > currentDotIndex ? 1 : -1;
            const stepsCount = Math.abs(targetIdx - currentDotIndex);
            const stepDuration = Math.min(
              SWIPE_TRANSITION_TIMEOUT,
              Math.max(90, Math.round(850 / stepsCount))
            );

            setJumpRange({
              minIdx: Math.min(currentDotIndex, targetIdx),
              maxIdx: Math.max(currentDotIndex, targetIdx),
            });

            // Start fetching target card while intermediate slots fly past
            const prevStepId = dotList[targetIdx - 1];
            const nextStepId = dotList[targetIdx + 1];
            const targetPromise: Promise<Swipe> = loadedSwipes[targetId]
              ? Promise.resolve(loadedSwipes[targetId])
              : stepDir > 0
                ? getNext(prevStepId !== undefined ? prevStepId : targetId - 1)
                : getPrev(nextStepId !== undefined ? nextStepId : targetId + 1);

            for (let step = 1; step <= stepsCount; step++) {
              setGoClassHandler();
              setLeft(-step * stepDir * windowWidth);
              await wait(stepDuration);
            }

            const resolvedTarget = await targetPromise;
            if (resolvedTarget?.id === null) {
              setJumpRange(null);
              setLeft(0);
              return;
            }

            if (resolvedTarget) {
              cacheSwipe(resolvedTarget);
            }

            if (onSwipe !== undefined) {
              onSwipe(resolvedTarget?.id ?? targetId);
            }

            // Remove `.go` transition before snapping offset back to 0 on new current card
            const allTargets = [
              getRef(fromId).current,
              getRef(targetId).current,
              ...dotList.map((id) => getRef(id).current),
            ];
            allTargets.forEach((el) => el?.classList.remove(s.go));

            const finalTargetSwipe: Swipe = resolvedTarget ||
              loadedSwipes[targetId] || {
                id: targetId,
                children: <div />,
              };

            const resolvedPrev =
              prevStepId !== undefined
                ? loadedSwipes[prevStepId] || (await getPrev(targetId))
                : undefined;
            const resolvedNext =
              nextStepId !== undefined
                ? loadedSwipes[nextStepId] || (await getNext(targetId))
                : undefined;

            cacheSwipe(resolvedPrev);
            cacheSwipe(resolvedNext);

            setJumpRange(null);
            setLeft(0);
            setCurrent(finalTargetSwipe);
            setPrev(resolvedPrev);
            setNext(resolvedNext);
            return;
          }
        }

        // Fallback if dots.list is not provided or id is not in dots.list
        let newCurrent: Swipe | undefined;
        let newPrev: Swipe | undefined;
        let newNext: Swipe | undefined;

        if (fromId === next?.id) {
          newCurrent = next;
          newNext = postNext;
          newPrev = current;
        } else if (fromId === prev?.id) {
          newCurrent = prev;
          newNext = current;
          newPrev = prePrev;
        } else if (fromId === prePrev?.id) {
          newCurrent = prePrev;
          newNext = prev;
          newPrev = prePrev?.id ? await getPrev(prePrev.id) : undefined;
        } else if (fromId === postNext?.id) {
          newCurrent = postNext;
          newPrev = next;
          newNext = postNext?.id ? await getNext(postNext.id) : undefined;
        } else {
          newCurrent = loadedSwipes[targetId] || (await getNext(targetId - 1));
          newNext = newCurrent?.id ? await getNext(newCurrent.id) : undefined;
          newPrev = newCurrent?.id ? await getPrev(newCurrent.id) : undefined;
        }

        cacheSwipe(newCurrent);
        cacheSwipe(newPrev);
        cacheSwipe(newNext);

        if (fromId < targetId) {
          await goSwipe({ newPrev, newNext, coeff: -1 }, newCurrent, undefined);
        } else {
          await goSwipe({ newPrev, newNext, coeff: 1 }, undefined, newCurrent);
        }
      } finally {
        setLoad(false);
      }
    },
    [
      load,
      blockSwipe,
      activeCurrentId,
      dotList,
      currentDotIndex,
      loadedSwipes,
      getNext,
      getPrev,
      setGoClassHandler,
      windowWidth,
      cacheSwipe,
      onSwipe,
      next,
      postNext,
      current,
      prev,
      prePrev,
      goSwipe,
    ]
  );

  /**
- Set button listeners
   */
  useEffect(() => {
    const buttonNext = current?.nextRef?.current;
    const buttonClose = current?.closeRef?.current;
    buttonNext?.addEventListener('click', clickNextHandler);
    buttonClose?.addEventListener('click', clickNextHandler);
    return (): void => {
      buttonNext?.removeEventListener('click', clickNextHandler);
      buttonClose?.removeEventListener('click', clickNextHandler);
    };
  }, [clickNextHandler, current]);

  /**
- Set width and height
   */
  useEffect(() => {
    const parentElement = containerRef?.current?.parentElement;
    const rects = parentElement?.getBoundingClientRect();
    const _width = rects?.width;
    const _height = rects?.height;
    if (_width && _height) {
      setWidth(_width);
      if (!__height) {
        setHeight(_height);
      } else {
        setHeight(__height);
      }
    }
  }, [containerRef, width, height, __height]);

  /**
- Save container left
   */
  useEffect(() => {
    const __left = containerRef?.current?.parentElement?.getBoundingClientRect()?.left;
    if (__left && !left) {
      _setLeft(__left);
    }
  }, [containerRef, left]);

  /**
- Auto slide
   */
  useEffect(() => {
    let clearAnimate: NodeJS.Timeout;
    if (durationAnimation) {
      clearAnimate = setInterval(() => {
        clickNextHandler();
      }, durationAnimation);
    }
    return () => {
      if (clearAnimate) {
        clearInterval(clearAnimate);
      }
    };
  }, [durationAnimation, clickNextHandler]);

  /**
- Set start cards
   */
  useEffect(() => {
    if (!current || initializedDefaultIdRef.current !== defaultCurrent.id) {
      setStartCards();
    }
  }, [current, defaultCurrent.id, setStartCards]);

  /**
- Save window width
   */
  useEffect(() => {
    const _windowWidth =
      containerRef.current?.parentElement?.clientWidth || document.body.clientWidth;
    if (!windowWidth && _windowWidth) {
      setWindowWidth(_windowWidth);
    }
  }, [windowWidth]);

  /**
- Run invitation animation
   */
  useEffect(() => {
    if (invitationAnimation && width && !animated) {
      if (prev && next) {
        animated = true;
        startInvitationAnimation(prev, next);
      }
    }
  }, [invitationAnimation, next, prev, startInvitationAnimation, width]);

  /**
- Listen resize
   */
  useEffect(() => {
    const resizeHandler = (): void => {
      const parentElement = containerRef?.current?.parentElement;
      const rects = parentElement?.getBoundingClientRect();
      const _width = rects?.width;
      const _height = rects?.height;
      const _windowWidth =
        containerRef.current?.parentElement?.clientWidth || document.body.clientWidth;
      if (_width && _height) {
        setWidth(_width);
        setHeight(__height || _height);
      }
      if (_windowWidth) {
        setWindowWidth(_windowWidth);
      }
    };
    window.addEventListener('resize', resizeHandler);
    return (): void => {
      window.removeEventListener('resize', resizeHandler);
    };
  }, [__height]);

  /**
- Set is mobile
   */
  useEffect(() => {
    if (typeof isMobile === 'undefined') {
      // @ts-ignore
      setIsMobile('ontouchstart' in window || typeof navigator?.msMaxTouchPoints !== 'undefined');
    }
  }, [isMobile]);

  /**
- Set pre values
   */
  useEffect(() => {
    setPreValues(prev, next);
  }, [prev, next, setPreValues]);

  return (
    <div className={s.container} ref={containerRef}>
      {/** absolute position cards */}
      {swipes.map((item) => {
        const slotOffset =
          item.offset ?? (item.type === 'prev' ? -1 : item.type === 'next' ? 1 : 0);
        const cardLeft = left + slotOffset * windowWidth;

        return (
          <Fragment key={item.id}>
            {item.id !== null && item.children !== null && width && (
              <div
                onTouchMove={onTouchWrapper('onTouchMove')}
                onTouchStart={onTouchWrapper('onTouchStart')}
                onTouchEnd={onTouchWrapper('onTouchEnd')}
                id={item.id?.toString()}
                style={{
                  width,
                  height,
                  left: cardLeft,
                }}
                className={clsx(
                  s.card,
                  item.type === 'prev' ? s.prev : item.type === 'next' ? s.next : ''
                )}
                ref={getRef(item.id)}
              >
                {/** Block of content */}
                <div className={clsx(s.content, darkTheme ? s.content_dark : '', className)}>
                  {item.children}
                </div>
              </div>
            )}
            {item.id === null && (
              <div
                style={{
                  width,
                  height,
                  left: cardLeft,
                }}
                className={clsx(
                  s.card,
                  item.type === 'prev' ? s.prev : item.type === 'next' ? s.next : ''
                )}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  height="24px"
                  viewBox="0 0 24 24"
                  width="24px"
                  fill={darkTheme ? 'grey' : 'black'}
                >
                  <path d="M0 0h24v24H0V0z" fill="none" />
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z" />
                </svg>
              </div>
            )}
          </Fragment>
        );
      })}
      {typeof isMobile !== 'undefined' && !isMobile && prev?.id !== null && (
        <div className={clsx(s.button, s.button__prev)}>
          <button
            className={clsx(s.icon__button, darkTheme ? s.icon__button_dark : s.icon__button_light)}
            type="button"
            disabled={load || isMobile}
            onClick={clickPrevHandler}
          >
            <SwiperButton darkTheme={darkTheme} />
          </button>
        </div>
      )}
      {typeof isMobile !== 'undefined' && !isMobile && next?.id !== null && (
        <div className={clsx(s.button, s.button__next)}>
          <button
            className={clsx(s.icon__button, darkTheme ? s.icon__button_dark : s.icon__button_light)}
            type="button"
            disabled={load || isMobile}
            onClick={clickNextHandler}
          >
            <SwiperButton darkTheme={darkTheme} />
          </button>
        </div>
      )}
      {dots !== undefined && (
        <div className={clsx(s.dots)}>
          {dots.list.map((item) => (
            <div
              role="button"
              onClick={dots.inactive ? undefined : clickDotHandler}
              tabIndex={item}
              key={item}
              className={clsx(
                s.dot,
                activeCurrent?.id === item ? s.active : '',
                dots.inactive ? s.dot__inactive : ''
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
