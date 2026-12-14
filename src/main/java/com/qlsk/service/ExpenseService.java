package com.qlsk.service;

import com.qlsk.dto.ExpenseDtos.*;
import com.qlsk.entity.Event;
import com.qlsk.entity.Expense;
import com.qlsk.entity.User;
import com.qlsk.repository.EventRepository;
import com.qlsk.repository.ExpenseRepository;
import com.qlsk.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;

    private void assertCanAccessEventExpenses(Event event, Long actorId) {
        if (actorId == null) return;
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new AccessDeniedException("Không tìm thấy người dùng"));
        boolean isAdmin = actor.getRole() != null && "ROLE_ADMIN".equals(actor.getRole().getName());
        if (!isAdmin && (event.getOrganizer() == null || !event.getOrganizer().getId().equals(actorId))) {
            throw new AccessDeniedException("Bạn không có quyền thao tác kinh phí sự kiện của ban tổ chức khác");
        }
    }

    @Transactional
    public ExpenseResponseDto addExpense(Long userId, ExpenseRequest request) {
        Event event = eventRepository.findById(request.getEventId())
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Người dùng không tồn tại"));
        assertCanAccessEventExpenses(event, userId);

        Expense expense = Expense.builder()
                .event(event)
                .title(request.getTitle())
                .description(request.getDescription())
                .amount(request.getAmount())
                .expenseDate(request.getExpenseDate())
                .note(request.getNote())
                .createdBy(user)
                .build();

        return toDto(expenseRepository.save(expense));
    }

    @Transactional(readOnly = true)
    public List<ExpenseResponseDto> getEventExpenses(Long eventId, Long actorId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));
        assertCanAccessEventExpenses(event, actorId);
        return getEventExpenses(eventId);
    }

    @Transactional(readOnly = true)
    public List<ExpenseResponseDto> getEventExpenses(Long eventId) {
        return expenseRepository.findByEventIdOrderByExpenseDateDesc(eventId).stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public BigDecimal getTotalExpensesByEvent(Long eventId) {
        return expenseRepository.sumAmountByEventId(eventId);
    }

    @Transactional
    public void deleteExpense(Long expenseId, Long actorId) {
        Expense expense = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new RuntimeException("Khoản chi không tồn tại"));
        assertCanAccessEventExpenses(expense.getEvent(), actorId);
        expenseRepository.delete(expense);
    }

    @Transactional
    public void deleteExpense(Long expenseId) {
        expenseRepository.deleteById(expenseId);
    }

    public ExpenseResponseDto toDto(Expense expense) {
        return ExpenseResponseDto.builder()
                .id(expense.getId())
                .eventId(expense.getEvent().getId())
                .title(expense.getTitle())
                .description(expense.getDescription())
                .amount(expense.getAmount())
                .expenseDate(expense.getExpenseDate())
                .note(expense.getNote())
                .createdByName(expense.getCreatedBy().getFullName())
                .createdAt(expense.getCreatedAt())
                .build();
    }
}
