<?php
/**
 * Registers the built-in condition operators on `init`.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic;
use Blakol\Configurator\ConditionalLogic\Operator\ContainsOperator;
use Blakol\Configurator\ConditionalLogic\Operator\EmptyOperator;
use Blakol\Configurator\ConditionalLogic\Operator\EqualsOperator;
use Blakol\Configurator\ConditionalLogic\Operator\NotEmptyOperator;
use Blakol\Configurator\ConditionalLogic\Operator\NotEqualsOperator;
use Blakol\Configurator\ConditionalLogic\Operator\Registry;
defined( 'ABSPATH' ) || exit;
final class BuiltinRegistrar {
	private const INIT_PRIORITY = 5;
	private Registry $registry;
	public function __construct( Registry $registry ) {
		$this->registry = $registry;
	}
	public function register(): void {
		add_action( 'init', [ $this, 'register_all' ], self::INIT_PRIORITY );
	}
	public function register_all(): void {
		$this->registry->register( new EqualsOperator() );
		$this->registry->register( new NotEqualsOperator() );
		$this->registry->register( new ContainsOperator() );
		$this->registry->register( new EmptyOperator() );
		$this->registry->register( new NotEmptyOperator() );
	}
}
