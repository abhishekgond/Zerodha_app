import React from "react";
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("../src/lib/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  API_URL: "http://localhost:3002",
  SITE_URL: "http://localhost:5173",
}));
vi.mock("react-chartjs-2", () => ({
  Doughnut: () => <div data-testid="doughnut" />,
  Bar: () => <div data-testid="bar" />,
  Line: ({ data }) => <div data-testid="line">{data.datasets[0].data.length} points</div>,
}));

import api from "../src/lib/api";
import AuthContext from "../src/context/AuthContext";
import WalletContext from "../src/context/WalletContext";
import MarketContext from "../src/context/MarketContext";
import MarketProvider from "../src/context/MarketProvider";
import GeneralContextProvider from "../src/context/GeneralContextProvider";
import useQuotes from "../src/hooks/useQuotes";
import WatchList from "../src/components/WatchList";
import Holdings from "../src/components/Holdings";
import Funds from "../src/components/Funds";
import Order from "../src/components/Order";
import PriceChart from "../src/components/PriceChart";

const q = (price, extra = {}) => ({ price, prevClose: price, change: 0, changePct: 0, source: "live", ...extra });

function Providers({ children, quotes = {}, balance = 0, refresh = vi.fn() }) {
  return (
    <AuthContext.Provider value={{ user: { username: "abhi", email: "a@b.c" } }}>
      <WalletContext.Provider value={{ balance, transactions: [], refresh }}>
        <MarketContext.Provider value={{ quotes, status: "live", subscribe: () => {}, unsubscribe: () => {} }}>
          <MemoryRouter>
            <GeneralContextProvider>{children}</GeneralContextProvider>
          </MemoryRouter>
        </MarketContext.Provider>
      </WalletContext.Provider>
    </AuthContext.Provider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  delete window.Razorpay;
});

// ---------------------------------------------------------------- live stream
describe("live market stream", () => {
  class FakeES {
    constructor(url, opts) { this.url = url; this.opts = opts; this.l = {}; FakeES.last = this; }
    addEventListener(t, f) { this.l[t] = f; }
    emit(data) { this.l.quotes({ data: JSON.stringify(data) }); }
    close() { this.closed = true; }
  }
  beforeEach(() => { vi.stubGlobal("EventSource", FakeES); FakeES.last = null; });
  afterEach(() => vi.unstubAllGlobals());

  function Probe() {
    const { quotes, status } = useQuotes(["TCS", "M&M"]);
    return <p>{status} | {quotes.TCS?.price ?? "none"}</p>;
  }

  test("connects with credentials, applies pushed quotes, closes on unmount", async () => {
    api.get.mockResolvedValue({ data: { TCS: q(3999) } });
    const { unmount } = render(<MarketProvider><Probe /></MarketProvider>);

    await waitFor(() => expect(FakeES.last).toBeTruthy());
    expect(FakeES.last.opts).toEqual({ withCredentials: true });
    expect(decodeURIComponent(FakeES.last.url)).toContain("/api/market/stream?symbols=M&M,TCS");

    // REST snapshot shows first
    expect(await screen.findByText(/3999/)).toBeInTheDocument();
    // a pushed tick updates it
    act(() => FakeES.last.emit({ TCS: q(4010.5) }));
    expect(await screen.findByText(/4010.5/)).toBeInTheDocument();

    const es = FakeES.last;
    unmount();
    expect(es.closed).toBe(true);
  });
});

// ----------------------------------------------------------- buy / sell window
describe("Buy / Sell window", () => {
  const open = async (props) => {
    render(
      <Providers quotes={{ TCS: q(100.5, { changePct: 1.2 }) }} {...props}>
        <WatchList />
      </Providers>
    );
    fireEvent.mouseEnter(await screen.findByText("TCS"));
  };
  beforeEach(() => {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url === "/api/watchlist" ? ["TCS"] : [] })
    );
  });

  test("shows the live price, order value, and posts the order", async () => {
    api.post.mockResolvedValue({ data: {} });
    const refresh = vi.fn();
    const user = userEvent.setup();
    await open({ balance: 1000, refresh });
    fireEvent.click(await screen.findByRole("button", { name: "Buy" }));

    expect(screen.getByRole("heading", { name: "Buy TCS" })).toBeInTheDocument();
    const qty = screen.getByLabelText(/quantity/i);
    await user.clear(qty);
    await user.type(qty, "3");
    expect(screen.getByText("₹301.50")).toBeInTheDocument(); // 3 x 100.50

    fireEvent.click(screen.getAllByRole("button", { name: "Buy" }).at(-1));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/orders", { symbol: "TCS", qty: 3, mode: "BUY" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Buy TCS" })).not.toBeInTheDocument());
  });

  test("blocks a BUY you cannot afford and points to Add funds", async () => {
    const user = userEvent.setup();
    await open({ balance: 50 });
    fireEvent.click(await screen.findByRole("button", { name: "Buy" }));
    expect(await screen.findByText(/insufficient funds/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /add funds/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Buy" }).at(-1)).toBeDisabled();
    expect(api.post).not.toHaveBeenCalled();
    // SELL does not need funds
    await user.click(screen.getAllByRole("button", { name: "SELL" })[0]);
    expect(screen.getAllByRole("button", { name: "Sell" }).at(-1)).toBeEnabled();
  });

  test("shows the server's rejection message", async () => {
    api.post.mockRejectedValue({ response: { data: { message: "You only hold 0 share(s) of TCS" } } });
    await open({ balance: 1000 });
    fireEvent.click(await screen.findByRole("button", { name: "Sell" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Sell" }).at(-1));
    expect(await screen.findByText(/only hold 0/)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------- watchlist
describe("Watchlist (stored in DB)", () => {
  test("renders live prices, searches/adds, removes", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve({
        data: url === "/api/watchlist" ? ["TCS", "INFY"]
          : url === "/api/market/stocks" ? [{ symbol: "RELIANCE", name: "Reliance Industries" }]
          : [],
      })
    );
    api.post.mockResolvedValue({ data: ["TCS", "INFY", "RELIANCE"] });
    api.delete.mockResolvedValue({ data: ["INFY"] });
    const user = userEvent.setup();

    render(
      <Providers quotes={{ TCS: q(3200, { changePct: 1.5 }), INFY: q(1500, { changePct: -0.8 }) }}>
        <WatchList />
      </Providers>
    );
    expect(await screen.findByText("₹3,200.00")).toBeInTheDocument();
    expect(screen.getByText("+1.50%")).toHaveClass("text-green-600");
    expect(screen.getByText("-0.80%")).toHaveClass("text-red-600");

    await user.type(screen.getByPlaceholderText(/search/i), "rel");
    await user.click(await screen.findByRole("button", { name: /reliance/i }));
    expect(api.post).toHaveBeenCalledWith("/api/watchlist", { symbol: "RELIANCE" });
    expect(await screen.findByText("RELIANCE")).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByText("TCS"));
    fireEvent.click(await screen.findByRole("button", { name: /remove/i }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/api/watchlist/TCS"));
    await waitFor(() => expect(screen.queryByText("TCS")).not.toBeInTheDocument());
  });
});

// ------------------------------------------------------------------ holdings
describe("Holdings with live prices", () => {
  test("P&L follows the streamed price", async () => {
    api.get.mockResolvedValue({
      data: [{ symbol: "INFY", name: "Infosys", qty: 2, avg: 1000, price: 1100, dayChangePct: 0.5 }],
    });
    render(<Providers quotes={{ INFY: q(1200, { changePct: 2 }) }}><Holdings /></Providers>);
    expect(await screen.findByText("₹1,200.00")).toBeInTheDocument(); // live LTP, not the stale 1100
    // P&L = (1200-1000)*2 = +400.00, shown in the row and the summary
    expect(screen.getAllByText(/\+400\.00/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Sell" })).toBeInTheDocument();
    expect(screen.getByTestId("bar")).toBeInTheDocument();
    expect(screen.getByTestId("doughnut")).toBeInTheDocument();
  });

  test("empty state", async () => {
    api.get.mockResolvedValue({ data: [] });
    render(<Providers><Holdings /></Providers>);
    expect(await screen.findByText(/don't have any holdings/i)).toBeInTheDocument();
  });
});

// --------------------------------------------------------------------- funds
describe("Funds + payments", () => {
  test("mock gateway: order -> pay -> verify -> wallet refreshed", async () => {
    api.post.mockImplementation((url) =>
      Promise.resolve({
        data: url === "/api/funds/deposit/order"
          ? { mode: "mock", orderId: "mock_order_1", amount: 100000, currency: "INR" }
          : { message: "Funds added", balance: 1000 },
      })
    );
    const refresh = vi.fn();
    render(<Providers balance={0} refresh={refresh}><Funds /></Providers>);

    fireEvent.click(screen.getByRole("button", { name: "Add funds" }));
    expect(await screen.findByText(/DEMO PAYMENT/)).toBeInTheDocument();
    expect(screen.getByText("Pay ₹1,000.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /pay now/i }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/api/funds/deposit/verify", {
        razorpay_order_id: "mock_order_1",
        razorpay_payment_id: expect.stringMatching(/^mock_pay_/),
      })
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(await screen.findByText(/Funds added/)).toBeInTheDocument();
  });

  test("Razorpay: opens Checkout with the server order and verifies the signed response", async () => {
    const opened = [];
    window.Razorpay = function (opts) { opened.push(opts); this.open = vi.fn(); this.on = vi.fn(); };
    api.post.mockImplementation((url) =>
      Promise.resolve({
        data: url === "/api/funds/deposit/order"
          ? { mode: "razorpay", keyId: "rzp_test_abc", orderId: "order_XYZ", amount: 250000, currency: "INR" }
          : { message: "Funds added", balance: 2500 },
      })
    );
    render(<Providers><Funds /></Providers>);
    fireEvent.change(screen.getByLabelText("Amount to add"), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("button", { name: "Add funds" }));

    await waitFor(() => expect(opened.length).toBe(1));
    expect(api.post).toHaveBeenCalledWith("/api/funds/deposit/order", { amount: 2500 });
    expect(opened[0]).toMatchObject({ key: "rzp_test_abc", order_id: "order_XYZ", amount: 250000, currency: "INR" });
    expect(opened[0].prefill.email).toBe("a@b.c");

    // Razorpay calls the handler after a successful payment
    await act(async () => opened[0].handler({
      razorpay_order_id: "order_XYZ", razorpay_payment_id: "pay_1", razorpay_signature: "sig_1",
    }));
    expect(api.post).toHaveBeenCalledWith("/api/funds/deposit/verify", {
      razorpay_order_id: "order_XYZ", razorpay_payment_id: "pay_1", razorpay_signature: "sig_1",
    });
  });

  test("an invalid amount never reaches the server (native validation blocks it)", async () => {
    render(<Providers><Funds /></Providers>);
    const input = screen.getByLabelText("Amount to add");
    fireEvent.change(input, { target: { value: "0" } });
    expect(input.validity.rangeUnderflow).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Add funds" }));
    expect(api.post).not.toHaveBeenCalled();
  });

  test("withdraw shows server error", async () => {
    api.post.mockRejectedValue({ response: { data: { message: "Insufficient funds" } } });
    render(<Providers><Funds /></Providers>);
    fireEvent.change(screen.getByLabelText("Amount to withdraw"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
    expect(await screen.findByText("Insufficient funds")).toBeInTheDocument();
  });
});

// -------------------------------------------------------------------- orders
describe("Orders", () => {
  test("lists executed and rejected orders with the reason", async () => {
    api.get.mockResolvedValue({
      data: [
        { _id: "1", symbol: "TCS", mode: "BUY", qty: 2, price: 100, amount: 200, status: "EXECUTED", createdAt: "2026-12-16T10:00:00Z" },
        { _id: "2", symbol: "INFY", mode: "SELL", qty: 9, price: 50, amount: 450, status: "REJECTED", reason: "You only hold 1 share(s) of INFY", createdAt: "2026-12-16T10:05:00Z" },
      ],
    });
    render(<Providers><Order /></Providers>);
    expect(await screen.findByText("EXECUTED")).toBeInTheDocument();
    expect(screen.getByText("REJECTED")).toBeInTheDocument();
    expect(screen.getByText(/only hold 1 share/)).toBeInTheDocument();
  });
});

// --------------------------------------------------------------------- chart
describe("PriceChart", () => {
  test("loads history and reloads when the range changes", async () => {
    api.get.mockResolvedValue({
      data: { source: "live", candles: [{ t: 1700000000000, c: 10 }, { t: 1700086400000, c: 12 }, { t: 1700172800000, c: 11 }] },
    });
    render(<PriceChart symbol="M&M" />);
    expect(await screen.findByText("3 points")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/market/history/M%26M", { params: { range: "1M" } });
    expect(screen.getByText("Market data")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "1D" }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/market/history/M%26M", { params: { range: "1D" } }));
  });

  test("flags simulated history", async () => {
    api.get.mockResolvedValue({ data: { source: "simulated", candles: [{ t: 1, c: 1 }, { t: 2, c: 2 }] } });
    render(<PriceChart symbol="TCS" />);
    expect(await screen.findByText("Simulated history")).toBeInTheDocument();
  });
});
