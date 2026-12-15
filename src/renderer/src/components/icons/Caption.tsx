import { DEFAULT_SIZE } from './constants';
import { IconProps } from './types';

export const CaptionIcon = ({
  color,
  size = DEFAULT_SIZE,
  className,
}: IconProps) => {
  const scale = size / DEFAULT_SIZE;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <g transform={`scale(${scale})`}>
        <path
          d="M7 3H15.5C17.157 3 18.5 4.343 18.5 6V11.25C18.5 12.907 17.157 14.25 15.5 14.25H7C5.343 14.25 4 12.907 4 11.25V6C4 4.343 5.343 3 7 3ZM7 5H15.5C16.052 5 16.5 5.448 16.5 6V11.25C16.5 11.802 16.052 12.25 15.5 12.25H7C6.448 12.25 6 11.802 6 11.25V6C6 5.448 6.448 5 7 5Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill={color ?? 'currentColor'}
        />
        <path
          d="M5 19H15.5C16.0523 19 16.5 19.4477 16.5 20C16.5 20.5523 16.0523 21 15.5 21H5C4.44772 21 4 20.5523 4 20C4 19.4477 4.44772 19 5 19Z"
          fill={color ?? 'currentColor'}
        />
        <path
          d="M5 16H19C19.5523 16 20 16.4477 20 17C20 17.5523 19.5523 18 19 18H5C4.44772 18 4 17.5523 4 17C4 16.4477 4.44772 16 5 16Z"
          fill={color ?? 'currentColor'}
        />
      </g>
    </svg>
  );
};
