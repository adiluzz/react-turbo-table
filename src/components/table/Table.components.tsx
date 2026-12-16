import { Box, TableCell, TableRow, Typography } from "@mui/material";
import { styled, Theme } from "@mui/material/styles";
import { Clickable } from "../common/classes.const";
import { PinSide } from "./columnPinning";

function solidHeaderBackground(theme: Theme): string {
    return theme.palette.mode === 'dark'
        ? theme.palette.grey[800]
        : theme.palette.grey[50];
}

function pinAxis(side: PinSide | undefined, offset: number | undefined): Record<string, number> {
    if (side === 'left') return { left: offset ?? 0 };
    if (side === 'right') return { right: offset ?? 0 };
    return {};
}

export const TableOverflowContainer = styled(Box, {
    shouldForwardProp: (prop) => prop !== '$isNested',
})<{ $isNested?: boolean }>(({ $isNested, theme }) => ({
    overflowX: $isNested ? 'visible' : 'auto',
    overflowY: $isNested ? 'visible' : 'auto',
    width: '100%',
    '&::-webkit-scrollbar': {
        height: '8px',
    },
    '&::-webkit-scrollbar-track': {
        backgroundColor: theme.palette.grey[100],
        borderRadius: '4px',
    },
    '&::-webkit-scrollbar-thumb': {
        backgroundColor: theme.palette.grey[400],
        borderRadius: '4px',
        '&:hover': {
            backgroundColor: theme.palette.grey[600],
        },
    },
}));

export const TableRowWrapper = TableRow;

export const TableDetail = styled(TableCell, {
    shouldForwardProp: (prop) => prop !== '$width' && prop !== '$isCheckbox' && prop !== '$pin' && prop !== '$pinOffset',
})<{ $width?: number; $isCheckbox?: boolean; $pin?: PinSide; $pinOffset?: number }>(({ $width, $isCheckbox, $pin, $pinOffset, theme }) => ({
    ...($isCheckbox ? {
        paddingTop: theme.spacing(1),
        paddingBottom: theme.spacing(1),
        paddingLeft: theme.spacing(1),
        paddingRight: 0,
    } : {
        padding: theme.spacing(1.5, 2),
    }),
    fontSize: '0.875rem',
    color: theme.palette.text.primary,
    // Keep content on one line to determine column width based on content
    whiteSpace: 'nowrap',
    overflow: $isCheckbox ? 'visible' : 'hidden',
    textOverflow: 'ellipsis',
    justifyContent: $isCheckbox ? 'center' : 'flex-start',
    verticalAlign: 'middle',
    // When width is specified, use it; otherwise let content determine width
    ...($width !== undefined ? {
        width: `${$width}px`,
        minWidth: `${$width}px`,
        maxWidth: `${$width}px`,
    } : {
        width: 'auto',
        minWidth: 'max-content',
    }),
    ...(!$isCheckbox && {
        '&:first-of-type': {
            paddingLeft: theme.spacing(3),
        },
        '&:last-of-type': {
            paddingRight: theme.spacing(3),
        },
    }),
    // Remove left padding from cell immediately after checkbox
    '&.checkbox-cell + .MuiTableCell-root': {
        paddingLeft: '0 !important',
    },
    // Pinned body cells stay opaque so scrolling cells do not show through.
    ...($pin ? {
        position: 'sticky',
        zIndex: 2,
        backgroundColor: theme.palette.background.default,
        ...pinAxis($pin, $pinOffset),
        '.MuiTableRow-root:hover > &': {
            backgroundColor: theme.palette.background.default,
            backgroundImage: `linear-gradient(${theme.palette.action.hover}, ${theme.palette.action.hover})`,
        },
    } : {}),
}));

export const FullWidthTableDetail = styled(TableCell)(({ theme }) => ({
    padding: 0,
    border: 'none',
    borderLeft: 'none !important',
    borderRight: 'none !important',
    borderTop: 'none !important',
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

export const GroupedCell = styled(Box, {
    shouldForwardProp: (prop) => prop !== '$stickyLeft',
})<{ $stickyLeft?: number }>(({ theme, $stickyLeft }) => ({
    padding: theme.spacing(1.5, 2),
    display: 'flex',
    alignItems: 'center',
    borderBottom: 'none',
    backgroundColor: 'transparent',
    minHeight: '48px',
    boxSizing: 'border-box',
    // The group label lives in a colspan cell that is as wide as the table.
    // When no column is pinned, shrink-wrap it and stick it to the scrollport
    // so horizontal scroll keeps the group name in view. A pinned column owns
    // that edge, so the label scrolls with the row instead.
    ...($stickyLeft !== undefined ? {
        position: 'sticky',
        left: $stickyLeft,
        width: 'max-content',
        maxWidth: '100%',
        zIndex: 2,
    } : {}),
}));

export const GroupedIndentation = styled(Box, {
    shouldForwardProp: (prop) => prop !== '$indentation',
})<{ $indentation: number }>(({ $indentation, theme }) => {
    return {
        width: 50 * $indentation,
        display: 'inline-block',
        height: 10,
        borderLeft: $indentation > 0 ? `1px solid ${theme.palette.divider}` : 'none',
        marginLeft: $indentation > 0 ? theme.spacing(1) : 0,
    }
});

export const TableWrapper = styled(Box)({
    width: '100%',
});

export const TableHeaderWrapper = styled(TableCell, {
    shouldForwardProp: (prop) => prop !== '$draggable' && prop !== '$width' && prop !== '$isCheckbox' && prop !== '$pin' && prop !== '$pinOffset' && prop !== '$stickyTop',
})<{ $draggable: boolean; $width?: number; $isCheckbox?: boolean; $pin?: PinSide; $pinOffset?: number; $stickyTop?: boolean }>(({ $draggable, $width, $isCheckbox, $pin, $pinOffset, $stickyTop, theme }) => {
    const headerBackground = solidHeaderBackground(theme);
    return {
        // Keep header on one line so width is determined by longest content (header or cell)
        whiteSpace: 'nowrap',
        cursor: $draggable ? 'grab' : 'default',
        fontWeight: 600,
        backgroundColor: headerBackground,
        color: theme.palette.text.primary,
        fontSize: '0.875rem',
        ...($isCheckbox ? {
            paddingTop: theme.spacing(1),
            paddingBottom: theme.spacing(1),
            paddingLeft: theme.spacing(1),
            paddingRight: 0,
        } : {
            padding: theme.spacing(2),
        }),
        borderBottom: `2px solid ${theme.palette.divider}`,
        verticalAlign: 'middle',
        justifyContent: $isCheckbox ? 'center' : 'flex-start',
        // When width is specified, use it; otherwise let content determine width
        ...($width !== undefined ? {
            width: `${$width}px`,
            minWidth: `${$width}px`,
            maxWidth: `${$width}px`,
        } : {
            width: 'auto',
            minWidth: 'max-content',
       }),
        ...(!$isCheckbox && {
            '&:first-of-type': {
                paddingLeft: theme.spacing(3),
            },
            '&:last-of-type': {
                paddingRight: theme.spacing(3),
            },
        }),
        // Pinned headers stick on both axes. Unpinned headers stick vertically only when asked.
        ...(($pin || $stickyTop) ? {
            position: 'sticky',
            top: 0,
            zIndex: $pin ? 4 : 3,
            backgroundColor: headerBackground,
            ...pinAxis($pin, $pinOffset),
        } : {}),
        '&:hover': {
            backgroundColor: theme.palette.mode === 'dark'
                ? theme.palette.grey[700]
                : theme.palette.grey[100],
        },
        '&:active': {
            cursor: $draggable ? 'grabbing' : 'default',
        },
    }
});

export const TableHeaderIconWrapper = styled(Box)({
    ...Clickable,
    verticalAlign: 'middle',
    display: 'inline-flex',
    alignItems: 'center',
    marginLeft: '8px',
    transition: 'transform 0.2s ease-in-out',
    '&:hover': {
        transform: 'scale(1.1)',
    },
});


export const TableHeaderTextWrapper = styled(Typography)(({ theme }) => ({
    marginRight: theme.spacing(0.5),
    display: 'inline-block',
    fontWeight: 600,
    fontSize: '0.875rem',
    color: theme.palette.text.primary,
}))