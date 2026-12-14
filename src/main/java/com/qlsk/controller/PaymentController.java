package com.qlsk.controller;

import com.qlsk.dto.PaymentDtos.*;
import com.qlsk.security.UserPrincipal;
import com.qlsk.service.PaymentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/orders/checkout")
    public ResponseEntity<OrderResponseDto> checkout(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CheckoutOrderRequest request,
            HttpServletRequest httpRequest) {
        String ip = httpRequest.getHeader("X-Forwarded-For");
        if (ip == null || ip.isBlank()) ip = httpRequest.getRemoteAddr();
        return ResponseEntity.ok(paymentService.checkoutOrder(principal.getId(), request, ip));
    }

    @GetMapping("/orders/{orderCode}")
    public ResponseEntity<OrderResponseDto> getOrder(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String orderCode) {
        return ResponseEntity.ok(paymentService.getOrderDetail(orderCode, principal.getId()));
    }

    @PostMapping("/orders/{orderCode}/cancel")
    public ResponseEntity<OrderResponseDto> cancelOrder(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String orderCode) {
        return ResponseEntity.ok(paymentService.cancelPendingOrder(orderCode, principal.getId()));
    }

    @PostMapping("/orders/{orderCode}/sandbox-confirm")
    public ResponseEntity<OrderResponseDto> sandboxConfirm(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String orderCode) {
        return ResponseEntity.ok(paymentService.confirmSandboxPayment(orderCode, principal.getId()));
    }

    @PostMapping("/payments/sepay/webhook")
    public ResponseEntity<Map<String, Object>> sepayWebhook(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody SePayWebhookPayload payload) {
        return ResponseEntity.ok(paymentService.handleSePayWebhook(authorization, payload));
    }

    @GetMapping("/payments/vnpay/return")
    public ResponseEntity<OrderResponseDto> vnpayReturn(@RequestParam Map<String, String> params) {
        return ResponseEntity.ok(paymentService.handleVnPayCallback(params));
    }

    @GetMapping("/payments/vnpay/ipn")
    public ResponseEntity<Map<String, String>> vnpayIpn(@RequestParam Map<String, String> params) {
        try {
            OrderResponseDto dto = paymentService.handleVnPayCallback(params);
            return ResponseEntity.ok(Map.of(
                    "RspCode", "00",
                    "Message", "Confirm Success",
                    "orderCode", dto.getOrderCode()
            ));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of("RspCode", "99", "Message", e.getMessage()));
        }
    }

    @PostMapping("/payments/vnpay/sandbox-sign")
    public ResponseEntity<Map<String, String>> vnpaySandboxSign(@Valid @RequestBody VnPaySandboxSignRequest req) {
        return ResponseEntity.ok(paymentService.buildVnPaySandboxSignedCallback(req));
    }
}
