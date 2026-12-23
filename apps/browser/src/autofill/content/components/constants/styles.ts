import { Theme } from "@bitwarden/common/platform/enums";

import { IconProps } from "../common-types";

const lightTheme = {
  transparent: {
    hover: `rgb(0 0 0 / 0.02)`,
  },
  shadow: `rgba(202, 209, 209)`,
  primary: {
    100: `rgba(225, 240, 242)`,
    300: `rgba(164, 207, 212)`,
    600: `rgba(11, 59, 64)`,
    700: `rgba(21, 78, 84)`,
  },
  secondary: {
    100: `rgba(240, 243, 243)`,
    300: `rgba(202, 209, 209)`,
    500: `rgba(127, 137, 138)`,
    600: `rgba(103, 115, 116)`,
    700: `rgba(77, 88, 89)`,
  },
  success: {
    100: `rgba(219, 244, 227)`,
    600: `rgba(33, 103, 64)`,
    700: `rgba(29, 81, 51)`,
  },
  danger: {
    100: `rgba(253, 231, 228)`,
    600: `rgba(165, 46, 46)`,
    700: `rgba(129, 38, 37)`,
  },
  warning: {
    100: `rgba(255, 237, 216)`,
    600: `rgba(131, 86, 13)`,
    700: `rgba(101, 66, 14)`,
  },
  info: {
    100: `rgba(225, 239, 251)`,
    600: `rgba(29, 94, 141)`,
    700: `rgba(26, 74, 110)`,
  },
  art: {
    primary: `rgba(11, 59, 64)`,
    accent: `rgba(124, 181, 187)`,
  },
  text: {
    main: `rgba(33, 41, 41)`,
    muted: `rgba(77, 88, 89)`,
    contrast: `rgba(255, 255, 255)`,
    alt2: `rgba(255, 255, 255)`,
    code: `rgba(32, 99, 106)`,
  },
  background: {
    DEFAULT: `rgba(255, 255, 255)`,
    alt: `rgba(248, 249, 250)`,
    alt2: `rgba(11, 59, 64)`,
    alt3: `rgba(21, 78, 84)`,
    alt4: `rgba(5, 39, 42)`,
  },
  brandLogo: `rgba(11, 59, 64)`,
  passwordSpecial: `rgba(165, 46, 46)`,
  passwordNumber: `rgba(32, 99, 106)`,
};

const darkTheme = {
  transparent: {
    hover: `rgb(255 255 255 / 0.02)`,
  },
  shadow: `rgba(0, 0, 0)`,
  primary: {
    100: `rgba(21, 78, 84)`,
    300: `rgba(32, 99, 106)`,
    600: `rgba(164, 207, 212)`,
    700: `rgba(198, 226, 229)`,
  },
  secondary: {
    100: `rgba(33, 41, 41)`,
    300: `rgba(57, 67, 68)`,
    500: `rgba(107, 118, 119)`,
    600: `rgba(148, 157, 158)`,
    700: `rgba(202, 209, 209)`,
  },
  success: {
    100: `rgba(24, 62, 39)`,
    600: `rgba(149, 218, 172)`,
    700: `rgba(186, 232, 200)`,
  },
  danger: {
    100: `rgba(101, 32, 30)`,
    600: `rgba(245, 173, 167)`,
    700: `rgba(250, 207, 202)`,
  },
  warning: {
    100: `rgba(79, 52, 13)`,
    600: `rgba(250, 196, 129)`,
    700: `rgba(255, 219, 175)`,
  },
  info: {
    100: `rgba(21, 58, 86)`,
    600: `rgba(158, 202, 239)`,
    700: `rgba(195, 223, 247)`,
  },
  art: {
    primary: `rgba(225, 240, 242)`,
    accent: `rgba(124, 181, 187)`,
  },
  text: {
    main: `rgba(224, 229, 229)`,
    muted: `rgba(202, 209, 209)`,
    contrast: `rgba(11, 17, 18)`,
    alt2: `rgba(255, 255, 255)`,
    code: `rgba(164, 207, 212)`,
  },
  background: {
    DEFAULT: `rgba(20, 27, 28)`,
    alt: `rgba(11, 17, 18)`,
    alt2: `rgba(25, 33, 34)`,
    alt3: `rgba(33, 41, 41)`,
    alt4: `rgba(11, 17, 18)`,
  },
  brandLogo: `rgba(225, 240, 242)`,
  passwordSpecial: `rgba(245, 173, 167)`,
  passwordNumber: `rgba(164, 207, 212)`,
};

export const themes = {
  light: lightTheme,
  dark: darkTheme,

  // For compatibility
  system: lightTheme,
};

export const spacing = {
  4: `16px`,
  3: `12px`,
  2: `8px`,
  "1.5": `6px`,
  1: `4px`,
};

export const border = {
  radius: {
    large: `4px`,
    full: `9999px`,
  },
};

export const typography = {
  body1: `
    line-height: 24px;
    font-family: Inter, sans-serif;
    font-size: 16px;
  `,
  body2: `
    line-height: 20px;
    font-family: Inter, sans-serif;
    font-size: 14px;
  `,
  helperMedium: `
    line-height: 16px;
    font-family: Inter, sans-serif;
    font-size: 13px;
  `,
};

export const ruleNames = {
  fill: "fill",
  stroke: "stroke",
} as const;

type RuleName = (typeof ruleNames)[keyof typeof ruleNames];

/*
 * `color` is an intentionally generic name here, since either fill or stroke may apply, due to
 * inconsistent SVG construction. This consequently precludes dynamic multi-colored icons here.
 */
export const buildIconColorRule = (color: string, rule: RuleName = ruleNames.fill) => `
  ${rule}: ${color};
`;

export const resolveIconColor = ({ color, disabled, theme }: IconProps) =>
  disabled ? themes[theme].secondary["300"] : color || themes[theme].text.main;

export const animations = {
  spin: `
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(359deg);
    }
  `,
};

export function scrollbarStyles(theme: Theme, color?: { thumb?: string; track?: string }) {
  const thumbColor = color?.thumb || themes[theme].secondary["500"];
  const trackColor = color?.track || themes[theme].background.alt;

  return {
    /* FireFox & Chrome support */
    default: `
      scrollbar-color: ${thumbColor} ${trackColor};
    `,
    /* Safari Support */
    safari: `
      ::-webkit-scrollbar {
        overflow: auto;
      }
      ::-webkit-scrollbar-thumb {
        border-width: 4px;
        border-style: solid;
        border-radius: 4px;
        border-color: transparent;
        background-clip: content-box;
        background-color: ${thumbColor};
      }
      ::-webkit-scrollbar-track {
        ${trackColor};
      }
      ::-webkit-scrollbar-thumb:hover {
        ${themes[theme].secondary["600"]};
      }
    `,
  };
}
