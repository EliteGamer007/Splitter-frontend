import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingPage from '../../components/pages/LandingPage';

jest.mock('@/components/ui/theme-provider', () => ({
    useTheme: () => ({ theme: 'dark', toggleTheme: jest.fn() })
}));

jest.mock('@/components/ui/WalkthroughTooltip', () => ({ children }) => <>{children}</>);

describe('LandingPage', () => {
    test('1️⃣ Renders Hero and Intro Text', () => {
        render(<LandingPage onNavigate={jest.fn()} />);
        // Use getAllByText because "Splitter" appears in nav and hero
        expect(screen.getAllByText(/Splitter/i)[0]).toBeInTheDocument();
    });

    test('2️⃣ Navigates to Signup on interaction', () => {
        const mockNavigate = jest.fn();
        render(<LandingPage onNavigate={mockNavigate} />);
        
        fireEvent.click(screen.getByRole('button', {name: 'Get Started'}));
        expect(mockNavigate).toHaveBeenCalledWith('signup');
    });

    test('demo playback pauses, resumes and stops after a single delivery replay', () => {
        jest.useFakeTimers();
        try {
            render(<LandingPage onNavigate={jest.fn()} />);
            const click = name => fireEvent.click(screen.getByRole('button', {name}));
            const advance = () => act(() => jest.advanceTimersByTime(5500));
            click('Play demo');
            advance();
            expect(screen.getByText('Alice shares a post')).toBeVisible();
            click('Pause demo');
            advance();
            expect(screen.getByText('Alice shares a post')).toBeVisible();
            click('Play demo');
            advance();
            expect(screen.getByText('Bob replies from Bravo')).toBeVisible();
            advance();
            advance();
            expect(screen.getByText('Two deliveries, one reply')).toBeVisible();
            expect(screen.getByRole('button', {name:'Play demo'})).toBeVisible();
        } finally {
            jest.useRealTimers();
        }
    });
});
