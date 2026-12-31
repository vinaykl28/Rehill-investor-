import { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion, MotionValue } from 'motion/react';

interface ScrollHighlightTextProps {
  text: string;
  className?: string;
}

function Word({
  word,
  progress,
  range,
}: {
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
}) {
  const opacity = useTransform(progress, range, [0.38, 1]);
  return (
    <span className="relative inline-block mr-[0.26em]">
      <motion.span style={{ opacity }} className="inline-block will-change-[opacity]">
        {word}
      </motion.span>
    </span>
  );
}

export default function ScrollHighlightText({ text, className = '' }: ScrollHighlightTextProps) {
  const containerRef = useRef<HTMLParagraphElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.88', 'end 0.55'],
  });

  if (reduceMotion) {
    return <p className={className}>{text}</p>;
  }

  const words = text.split(' ');

  return (
    <p ref={containerRef} className={className}>
      {words.map((word, i) => {
        const start = i / words.length;
        const end = Math.min(1, start + 1.8 / words.length);
        return <Word key={`${i}-${word}`} word={word} progress={scrollYProgress} range={[start, end]} />;
      })}
    </p>
  );
}
